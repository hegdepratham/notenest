import { useEffect, useState } from 'react';
import AuthScreen from './components/AuthScreen.jsx';
import NoteCard from './components/NoteCard.jsx';
import NoteModal from './components/NoteModal.jsx';
import { exportAllNotesAsMarkdown } from './utils/exportNotes.js';

const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:3001').replace(/\/+$/, '');
const NOTES_URL = `${API_BASE}/notes`;
const TOKEN_KEY = 'notenest_token';

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '');
  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(Boolean(localStorage.getItem(TOKEN_KEY)));

  const [notes, setNotes] = useState([]);
  const [activeSession, setActiveSession] = useState(null); // null = Personal, or 'ABC123'
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [sessionError, setSessionError] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [liveConnected, setLiveConnected] = useState(false);

  // Verify existing saved token on startup
  useEffect(() => {
    if (!token) {
      setAuthChecking(false);
      return;
    }

    fetch(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => {
        setUser(data.user);
      })
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
        setToken('');
        setUser(null);
      })
      .finally(() => {
        setAuthChecking(false);
      });
  }, [token]);

  // Load notes for either the personal notebook or the active shared session,
  // and open a live-sync stream scoped to that notebook/session.
  useEffect(() => {
    if (!token || !user) return;

    fetchNotes(token, activeSession);

    const sessionParam = activeSession
      ? `&session=${encodeURIComponent(activeSession)}`
      : '';
    const eventSource = new EventSource(
      `${API_BASE}/events?token=${encodeURIComponent(token)}${sessionParam}`
    );

    eventSource.onopen = () => setLiveConnected(true);
    eventSource.onerror = () => setLiveConnected(false);

    eventSource.addEventListener('note:created', (event) => {
      const createdNote = JSON.parse(event.data);
      setNotes((prev) =>
        prev.some((item) => item.id === createdNote.id)
          ? prev
          : [...prev, createdNote]
      );
    });

    eventSource.addEventListener('note:updated', (event) => {
      const updatedNote = JSON.parse(event.data);
      setNotes((prev) =>
        prev.map((item) => (item.id === updatedNote.id ? updatedNote : item))
      );
    });

    eventSource.addEventListener('note:deleted', (event) => {
      const { id } = JSON.parse(event.data);
      setNotes((prev) => prev.filter((item) => item.id !== id));
    });

    return () => {
      eventSource.close();
      setLiveConnected(false);
    };
  }, [token, user, activeSession]);

  function handleAuthenticated(newToken, signedInUser) {
    localStorage.setItem(TOKEN_KEY, newToken);
    setToken(newToken);
    setUser(signedInUser);
  }

  async function handleLogout() {
    try {
      await fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // Ignore network errors during logout
    }
    localStorage.removeItem(TOKEN_KEY);
    setToken('');
    setUser(null);
    setActiveSession(null);
    setNotes([]);
    setSelectedTag(null);
    setSearchQuery('');
  }

  function clearExpiredSession() {
    localStorage.removeItem(TOKEN_KEY);
    setToken('');
    setUser(null);
    setActiveSession(null);
    setNotes([]);
    setSelectedTag(null);
    setSearchQuery('');
  }

  async function handleStartSession() {
    setSessionError('');
    try {
      const response = await fetch(`${API_BASE}/collab/create`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.status === 401) {
        clearExpiredSession();
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setSessionError(data.error || 'Could not start session.');
        return;
      }
      setSelectedTag(null);
      setSearchQuery('');
      setActiveSession(data.code);
    } catch {
      setSessionError('Could not reach server to start session.');
    }
  }

  async function handleJoinSession(event) {
    event.preventDefault();
    setSessionError('');
    const code = joinCodeInput.trim().toUpperCase();
    if (!code) return;

    try {
      const response = await fetch(`${API_BASE}/collab/join`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ code }),
      });
      if (response.status === 401) {
        clearExpiredSession();
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setSessionError(data.error || 'Could not join session.');
        return;
      }
      setJoinCodeInput('');
      setSelectedTag(null);
      setSearchQuery('');
      setActiveSession(data.code);
    } catch {
      setSessionError('Could not reach server to join session.');
    }
  }

  function handleLeaveSession() {
    setActiveSession(null);
    setSessionError('');
    setSelectedTag(null);
    setSearchQuery('');
  }

  function handleCopySessionCode() {
    if (!activeSession) return;
    navigator.clipboard.writeText(activeSession);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1500);
  }

  async function fetchNotes(activeToken, sessionCode) {
    setLoading(true);
    setError('');
    try {
      const url = sessionCode
        ? `${NOTES_URL}?session=${encodeURIComponent(sessionCode)}`
        : NOTES_URL;
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (response.status === 401) {
        clearExpiredSession();
        return;
      }
      if (!response.ok) throw new Error('Failed to load notes.');
      const data = await response.json();
      setNotes(data);
    } catch {
      setError('Cannot reach the NoteNest API at http://localhost:3001.');
    } finally {
      setLoading(false);
    }
  }

  function openNewModal() {
    setEditingNote(null);
    setModalOpen(true);
  }

  function openEditModal(note) {
    setEditingNote(note);
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditingNote(null);
  }

  async function handleSaveNote(noteData) {
    const isEditing = Boolean(editingNote);
    const url = isEditing ? `${NOTES_URL}/${editingNote.id}` : NOTES_URL;
    const method = isEditing ? 'PUT' : 'POST';

    const payload = isEditing
      ? noteData
      : { ...noteData, sessionCode: activeSession };

    const response = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || 'Could not save note.');
    }

    if (isEditing) {
      setNotes((prev) =>
        prev.map((item) => (item.id === result.id ? result : item))
      );
    } else {
      setNotes((prev) =>
        prev.some((item) => item.id === result.id) ? prev : [...prev, result]
      );
    }

    closeModal();
  }

  async function handleDeleteNote(id) {
    const response = await fetch(`${NOTES_URL}/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) return;
    setNotes((prev) => prev.filter((item) => item.id !== id));
  }

  async function handleTogglePin(note) {
    const response = await fetch(`${NOTES_URL}/${note.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ pinned: !note.pinned }),
    });
    if (!response.ok) return;
    const updated = await response.json();
    setNotes((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
  }

  function handleTagClick(tag) {
    setSelectedTag((current) => (current === tag ? null : tag));
  }

  if (authChecking) {
    return <p className="status-text">Checking session...</p>;
  }

  if (!user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  const allTags = Array.from(
    new Set(notes.flatMap((note) => note.tags || []))
  ).sort();

  const filteredNotes = notes.filter((note) => {
    if (selectedTag && !(note.tags || []).includes(selectedTag)) {
      return false;
    }

    const query = searchQuery.trim().toLowerCase();
    if (!query) return true;

    const inTitle = note.title.toLowerCase().includes(query);
    const inContent = (note.content || '').toLowerCase().includes(query);
    const inTags = (note.tags || []).some((t) =>
      t.toLowerCase().includes(query)
    );
    return inTitle || inContent || inTags;
  });

  const sortedNotes = [...filteredNotes].sort((a, b) => {
    if (a.pinned !== b.pinned) {
      return a.pinned ? -1 : 1;
    }
    return new Date(b.createdAt) - new Date(a.createdAt);
  });

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand">
          <h1 className="serif-title">NoteNest</h1>
          <span className="note-count">
            {notes.length} {notes.length === 1 ? 'note' : 'notes'}
          </span>
          <span className={`live-badge ${liveConnected ? 'connected' : ''}`}>
            <span className="live-dot" />
            {liveConnected ? 'Synced' : 'Offline'}
          </span>
        </div>

        <div className="user-bar">
          <span className="user-pill">
            <span className="user-avatar">
              {user.displayName.charAt(0).toUpperCase()}
            </span>
            {user.displayName}
          </span>
          <button type="button" className="ghost-btn" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </header>

      <div className="session-bar">
        {activeSession ? (
          <div className="session-active">
            <span className="session-label">
              Shared session: <strong className="session-code">{activeSession}</strong>
            </span>
            <button
              type="button"
              className="ghost-btn"
              onClick={handleCopySessionCode}
            >
              {copiedCode ? 'Copied!' : 'Copy code'}
            </button>
            <button
              type="button"
              className="ghost-btn"
              onClick={handleLeaveSession}
            >
              Back to personal notes
            </button>
          </div>
        ) : (
          <div className="session-idle">
            <span className="session-label">Personal notebook</span>
            <div className="session-controls">
              <button
                type="button"
                className="secondary-btn small-btn"
                onClick={handleStartSession}
              >
                Start shared session
              </button>
              <form onSubmit={handleJoinSession} className="join-form">
                <input
                  type="text"
                  className="join-input"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value)}
                  placeholder="Enter code..."
                  maxLength={8}
                />
                <button type="submit" className="secondary-btn small-btn">
                  Join
                </button>
              </form>
            </div>
          </div>
        )}
        {sessionError && <div className="session-error">{sessionError}</div>}
      </div>

      <div className="controls-row">
        <input
          type="search"
          className="search-input"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search your notes..."
        />
        <div className="controls-actions">
          <button
            type="button"
            className="secondary-btn"
            onClick={() => exportAllNotesAsMarkdown(sortedNotes)}
            disabled={notes.length === 0}
            title="Download all notes as a single Markdown file"
          >
            Export .md
          </button>
          <button type="button" className="primary-btn" onClick={openNewModal}>
            + New note
          </button>
        </div>
      </div>

      {allTags.length > 0 && (
        <div className="tag-filter-bar">
          <button
            type="button"
            className={`tag-chip ${selectedTag === null ? 'active' : ''}`}
            onClick={() => setSelectedTag(null)}
          >
            All
          </button>
          {allTags.map((tag) => (
            <button
              key={tag}
              type="button"
              className={`tag-chip ${selectedTag === tag ? 'active' : ''}`}
              onClick={() => handleTagClick(tag)}
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      {error && <div className="error-banner">{error}</div>}

      {loading ? (
        <p className="status-text">Loading your notes...</p>
      ) : sortedNotes.length === 0 ? (
        <div className="empty-state">
          <p>
            {notes.length === 0
              ? 'Your notebook is empty. Click "+ New note" to jot something down.'
              : 'No notes match your search or selected tag.'}
          </p>
        </div>
      ) : (
        <main className="notes-grid">
          {sortedNotes.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              selectedTag={selectedTag}
              onTagClick={handleTagClick}
              onEdit={openEditModal}
              onDelete={handleDeleteNote}
              onTogglePin={handleTogglePin}
            />
          ))}
        </main>
      )}

      {modalOpen && (
        <NoteModal
          initialNote={editingNote}
          onSave={handleSaveNote}
          onClose={closeModal}
        />
      )}
    </div>
  );
}
