const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 3001;
const DATA_FILE = process.env.DATA_FILE
  ? path.resolve(process.env.DATA_FILE)
  : path.join(__dirname, 'data', 'store.json');

// Middleware: allow requests from our React app
app.use(cors());
app.use(express.json());

// Persistent storage (atomic JSON file store; zero native dependencies)
let users = []; // { id, username, displayName, passwordHash, createdAt }
let authSessions = new Map(); // token -> { userId, expiresAt }
let collabRooms = new Map(); // code -> { code, createdBy, members: Set<userId> }
let notes = []; // { id, userId, sessionId, title, content, tags, colour, pinned, createdAt }

// Connected browser tabs listening for live updates: Map<res, { userId, sessionId }>
const sseClients = new Map();

function saveStore() {
  const dir = path.dirname(DATA_FILE);
  fs.mkdirSync(dir, { recursive: true });

  const now = Date.now();
  const activeSessions = Array.from(authSessions.entries()).filter(
    ([, s]) => s && s.expiresAt > now
  );
  const serializedRooms = Array.from(collabRooms.entries()).map(([code, room]) => [
    code,
    {
      code: room.code,
      createdBy: room.createdBy,
      members: Array.from(room.members),
    },
  ]);

  const payload = JSON.stringify(
    {
      users,
      authSessions: activeSessions,
      collabRooms: serializedRooms,
      notes,
    },
    null,
    2
  );

  const tmpPath = `${DATA_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, payload, 'utf8');
  fs.renameSync(tmpPath, DATA_FILE);
}

function loadStore() {
  if (!fs.existsSync(DATA_FILE)) return false;
  try {
    const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    users = Array.isArray(raw.users) ? raw.users : [];
    const now = Date.now();
    authSessions = new Map(
      (Array.isArray(raw.authSessions) ? raw.authSessions : []).filter(
        ([, s]) => s && s.expiresAt > now
      )
    );
    collabRooms = new Map(
      (Array.isArray(raw.collabRooms) ? raw.collabRooms : []).map(([code, room]) => [
        code,
        {
          code: room.code,
          createdBy: room.createdBy,
          members: new Set(Array.isArray(room.members) ? room.members : []),
        },
      ])
    );
    notes = Array.isArray(raw.notes) ? raw.notes : [];
    return true;
  } catch (err) {
    console.error('Failed to load store.json, starting fresh:', err.message);
    return false;
  }
}

// --- Password & Auth Session Helpers ---

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  const [salt, originalHash] = storedHash.split(':');
  const hashBuffer = crypto.scryptSync(password, salt, 64);
  const originalBuffer = Buffer.from(originalHash, 'hex');
  return crypto.timingSafeEqual(hashBuffer, originalBuffer);
}

function createAuthSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + 24 * 60 * 60 * 1000; // 24 hours
  authSessions.set(token, { userId, expiresAt });
  saveStore();
  return token;
}

function getUserFromToken(token) {
  if (!token) return null;
  const session = authSessions.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    authSessions.delete(token);
    saveStore();
    return null;
  }
  return users.find((u) => u.id === session.userId) || null;
}

// Strip internal fields before sending a note to the client
function toPublicNote(note) {
  return {
    id: note.id,
    title: note.title,
    content: note.content,
    tags: note.tags,
    colour: note.colour,
    pinned: note.pinned,
    createdAt: note.createdAt,
  };
}

function createWelcomeNoteForUser(userId, displayName) {
  notes.push({
    id: crypto.randomUUID(),
    userId,
    sessionId: null,
    title: `Welcome, ${displayName}`,
    content:
      '# Your private NoteNest\n- Notes here are **private to your account**.\n- Click **Start session** to invite a friend into a shared session with their own account.',
    tags: ['welcome', 'tips'],
    colour: '#fff9e6',
    pinned: true,
    createdAt: new Date().toISOString(),
  });
}

// Load persisted state or seed demo account on first boot
(function initStore() {
  const loaded = loadStore();
  if (!loaded || users.length === 0) {
    const demoId = crypto.randomUUID();
    users.push({
      id: demoId,
      username: 'asha',
      displayName: 'Asha',
      passwordHash: hashPassword('notenest123'),
      createdAt: new Date().toISOString(),
    });
    createWelcomeNoteForUser(demoId, 'Asha');
    saveStore();
  }
})();

// Middleware: require a valid login token
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : null;
  const token = bearerToken || req.query.token;

  const user = getUserFromToken(token);
  if (!user) {
    return res.status(401).json({ error: 'Please sign in to access your notes.' });
  }

  req.user = user;
  req.token = token;
  next();
}

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', users: users.length, notes: notes.length });
});

// --- Auth Routes ---

app.post('/auth/register', (req, res) => {
  const { username, password, displayName } = req.body || {};

  if (typeof username !== 'string' || username.trim().length < 2) {
    return res.status(400).json({
      error: 'Username must be at least 2 characters.',
    });
  }
  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({
      error: 'Password must be at least 6 characters.',
    });
  }

  const normalizedUsername = username.trim().toLowerCase();
  if (users.some((u) => u.username === normalizedUsername)) {
    return res.status(409).json({
      error: 'That username is already taken. Try another one.',
    });
  }

  const cleanDisplayName =
    typeof displayName === 'string' && displayName.trim().length > 0
      ? displayName.trim()
      : username.trim();

  const newUser = {
    id: crypto.randomUUID(),
    username: normalizedUsername,
    displayName: cleanDisplayName,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };

  users.push(newUser);
  createWelcomeNoteForUser(newUser.id, newUser.displayName);

  const token = createAuthSession(newUser.id);
  res.status(201).json({
    token,
    user: {
      id: newUser.id,
      username: newUser.username,
      displayName: newUser.displayName,
    },
  });
});

app.post('/auth/login', (req, res) => {
  const { username, password } = req.body || {};

  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Username and password are required.' });
  }

  const normalizedUsername = username.trim().toLowerCase();
  const user = users.find((u) => u.username === normalizedUsername);

  if (!user || !verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  const token = createAuthSession(user.id);
  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
    },
  });
});

app.post('/auth/logout', requireAuth, (req, res) => {
  authSessions.delete(req.token);
  saveStore();
  res.json({ message: 'Signed out.' });
});

app.get('/auth/me', requireAuth, (req, res) => {
  res.json({
    user: {
      id: req.user.id,
      username: req.user.username,
      displayName: req.user.displayName,
    },
  });
});

// --- Shared Collaboration Session Routes ---

function generateRoomCode() {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function isMemberOfRoom(userId, code) {
  const room = collabRooms.get(code);
  return Boolean(room && room.members.has(userId));
}

// POST /collab/create — Start a new shared session and return its join code
app.post('/collab/create', requireAuth, (req, res) => {
  let code = generateRoomCode();
  while (collabRooms.has(code)) {
    code = generateRoomCode();
  }

  collabRooms.set(code, {
    code,
    createdBy: req.user.id,
    members: new Set([req.user.id]),
  });
  saveStore();

  res.status(201).json({ code });
});

// POST /collab/join — Join an existing shared session using its code
app.post('/collab/join', requireAuth, (req, res) => {
  const rawCode = req.body && req.body.code;
  const code = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : '';

  if (!code) {
    return res.status(400).json({ error: 'Please enter a session code.' });
  }

  const room = collabRooms.get(code);
  if (!room) {
    return res.status(404).json({
      error: `No active session found with code "${code}".`,
    });
  }

  room.members.add(req.user.id);
  saveStore();
  res.json({ code: room.code });
});

// --- Live Sync (Server-Sent Events, scoped to personal notebook OR shared session) ---

function broadcastChange(userId, sessionId, eventName, payload) {
  const message = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const [clientRes, info] of sseClients.entries()) {
    if (sessionId) {
      if (info.sessionId === sessionId) {
        clientRes.write(message);
      }
    } else if (info.userId === userId && info.sessionId === null) {
      clientRes.write(message);
    }
  }
}

app.get('/events', requireAuth, (req, res) => {
  const rawSession = req.query.session;
  const sessionId =
    typeof rawSession === 'string' && rawSession.trim().length > 0
      ? rawSession.trim().toUpperCase()
      : null;

  if (sessionId && !isMemberOfRoom(req.user.id, sessionId)) {
    return res.status(403).json({ error: 'You have not joined this session.' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  res.write(': connected\n\n');
  sseClients.set(res, { userId: req.user.id, sessionId });

  req.on('close', () => {
    sseClients.delete(res);
  });
});

// --- Notes Helpers & Routes ---

function normalizeTags(tags) {
  if (!Array.isArray(tags)) return [];
  return tags
    .map((tag) => String(tag).trim())
    .filter((tag) => tag.length > 0);
}

function canAccessNote(userId, note) {
  if (note.sessionId) {
    return isMemberOfRoom(userId, note.sessionId);
  }
  return note.userId === userId;
}

// GET /notes — List personal notes, or notes for ?session=CODE
app.get('/notes', requireAuth, (req, res) => {
  const rawSession = req.query.session;
  const sessionId =
    typeof rawSession === 'string' && rawSession.trim().length > 0
      ? rawSession.trim().toUpperCase()
      : null;

  if (sessionId) {
    if (!isMemberOfRoom(req.user.id, sessionId)) {
      return res.status(403).json({ error: 'Join this session first to view its notes.' });
    }
    const sessionNotes = notes
      .filter((item) => item.sessionId === sessionId)
      .map(toPublicNote);
    return res.json(sessionNotes);
  }

  const personalNotes = notes
    .filter((item) => item.sessionId === null && item.userId === req.user.id)
    .map(toPublicNote);
  res.json(personalNotes);
});

// POST /notes — Create a note (personal by default, or inside sessionCode)
app.post('/notes', requireAuth, (req, res) => {
  const { title, content, tags, colour, pinned, sessionCode } = req.body || {};

  if (typeof title !== 'string' || title.trim().length === 0) {
    return res.status(400).json({
      error: 'Validation error: "title" is required and must be a non-empty text string.',
    });
  }

  const sessionId =
    typeof sessionCode === 'string' && sessionCode.trim().length > 0
      ? sessionCode.trim().toUpperCase()
      : null;

  if (sessionId && !isMemberOfRoom(req.user.id, sessionId)) {
    return res.status(403).json({ error: 'You have not joined this session.' });
  }

  const newNote = {
    id: crypto.randomUUID(),
    userId: req.user.id,
    sessionId,
    title: title.trim(),
    content: typeof content === 'string' ? content : '',
    tags: normalizeTags(tags),
    colour:
      typeof colour === 'string' && colour.trim().length > 0
        ? colour.trim()
        : '#ffffff',
    pinned: Boolean(pinned),
    createdAt: new Date().toISOString(),
  };

  notes.push(newNote);
  saveStore();
  const publicNote = toPublicNote(newNote);
  broadcastChange(req.user.id, sessionId, 'note:created', publicNote);
  res.status(201).json(publicNote);
});

// PUT /notes/:id — Update a personal or joined-session note
app.put('/notes/:id', requireAuth, (req, res) => {
  const { id } = req.params;
  const note = notes.find(
    (item) => item.id === id && canAccessNote(req.user.id, item)
  );

  if (!note) {
    return res.status(404).json({
      error: `Note not found: no note exists with id "${id}".`,
    });
  }

  const { title, content, tags, colour, pinned } = req.body || {};

  if (title !== undefined) {
    if (typeof title !== 'string' || title.trim().length === 0) {
      return res.status(400).json({
        error: 'Validation error: "title" must be a non-empty text string.',
      });
    }
    note.title = title.trim();
  }

  if (content !== undefined) {
    note.content = typeof content === 'string' ? content : '';
  }

  if (tags !== undefined) {
    note.tags = normalizeTags(tags);
  }

  if (colour !== undefined) {
    note.colour =
      typeof colour === 'string' && colour.trim().length > 0
        ? colour.trim()
        : '#ffffff';
  }

  if (pinned !== undefined) {
    note.pinned = Boolean(pinned);
  }

  saveStore();
  const publicNote = toPublicNote(note);
  broadcastChange(note.userId, note.sessionId, 'note:updated', publicNote);
  res.json(publicNote);
});

// DELETE /notes/:id — Delete a personal or joined-session note
app.delete('/notes/:id', requireAuth, (req, res) => {
  const { id } = req.params;
  const index = notes.findIndex(
    (item) => item.id === id && canAccessNote(req.user.id, item)
  );

  if (index === -1) {
    return res.status(404).json({
      error: `Note not found: no note exists with id "${id}".`,
    });
  }

  const [deletedNote] = notes.splice(index, 1);
  saveStore();
  broadcastChange(deletedNote.userId, deletedNote.sessionId, 'note:deleted', {
    id: deletedNote.id,
  });
  res.json({
    message: 'Note deleted successfully.',
    deleted: toPublicNote(deletedNote),
  });
});

// Error-handling middleware: catches invalid JSON bodies without crashing
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      error: 'Invalid JSON: please check the formatting of your request body.',
    });
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`NoteNest API running at http://localhost:${PORT} (data: ${DATA_FILE})`);
});
