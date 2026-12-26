# NoteNest

A real-time Markdown note-taking web app built with Express, React (Vite), Server-Sent Events (SSE), per-user accounts, shared collaborative sessions, and persistent file-backed storage.

## Features

- **Express REST API** (`GET`, `POST`, `PUT`, `DELETE /notes`, plus `GET /health`) with validation and error handling
- **Persistent Storage**: Zero-dependency atomic JSON file store (`server/data/store.json`, configurable via `DATA_FILE`) so users, sessions, rooms, and notes survive server restarts
- **Authentication & Shared Sessions**: Personal accounts (`scrypt` password hashing with random salt + `timingSafeEqual`) plus 6-character session codes for live collaboration between separate accounts
- **Real-Time Live Sync**: Server-Sent Events (`/events`) sync note changes across open tabs and collaborators instantly
- **Classic React UI**: Multi-column card grid, card colours, pin-to-top, clickable tag chips, live search, and modal editor
- **Sanitized Markdown**: Edit/Preview toggle powered by `marked` and `DOMPurify`
- **Export**: Download individual notes as `.pdf` (`jsPDF`) or all notes as a single `.md` file

## Run Locally

1. **Start the backend API** (`http://localhost:3001`):
   ```bash
   cd server
   npm install
   npm start
   ```

2. **Start the frontend** (`http://localhost:5173`):
   ```bash
   cd client
   npm install
   npm run dev
   ```

A starter account (`asha` / `notenest123`) is seeded on first boot when the data store is empty, or you can register your own account.

## Environment Variables

**Server (`server/`):**
- `PORT` (default `3001`)
- `DATA_FILE` (optional path to persistent JSON store; defaults to `server/data/store.json`)

**Client (`client/`):**
- `VITE_API_URL` (optional backend URL; defaults to `http://localhost:3001`)

## Hosting (Free Tier)

### 1. Backend (`server/`) on Render
- Create a **Web Service** pointing to this repo.
- **Root Directory**: `server`
- **Build Command**: `npm install`
- **Start Command**: `npm start`
- **Note**: On ephemeral filesystems, attach a persistent disk and point `DATA_FILE` to a path inside that mount so data survives redeploys.

### 2. Frontend (`client/`) on Vercel or Render
- **Root Directory**: `client`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Environment Variable**: set `VITE_API_URL` to your deployed backend URL.
