# NoteNest

A real-time Markdown note-taking web app built with Express, React (Vite), Server-Sent Events (SSE), and per-user / shared-session support.

## Features
- **Express REST API** (`POST`, `GET`, `PUT`, `DELETE /notes`) with validation and error handling
- **Classic React UI**: multi-column card grid, card colours, pin-to-top, clickable tag chips, live search, and modal editor
- **Authentication & Shared Sessions**: personal accounts (`scrypt` password hashing) plus 6-character session codes so friends can collaborate live from separate accounts
- **Real-Time Live Sync**: Server-Sent Events (`/events`) sync changes across open tabs instantly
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

Demo account: `asha` / `notenest123` (or create your own account).

## Hosting (Free Tier)

### 1. Backend (`server/`) on Render
- Create a **Web Service** on [Render](https://render.com) pointing to your GitHub repo.
- **Root Directory**: `server`
- **Build Command**: `npm install`
- **Start Command**: `npm start`
- Copy your deployed backend URL (e.g. `https://notenest-api.onrender.com`).

### 2. Frontend (`client/`) on Vercel or Render
- Create a project on [Vercel](https://vercel.com) (or a Static Site on Render) pointing to your GitHub repo.
- **Root Directory**: `client`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Environment Variable**: set `VITE_API_URL` to your backend URL (e.g. `https://notenest-api.onrender.com`).
