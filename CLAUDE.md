# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

```bash
# Backend (from backend/)
npm run dev        # Start with nodemon (auto-reload on changes)
npm start          # Production start

# Frontend (from frontend/)
npm run dev        # Start Vite dev server at localhost:5173
npm run build      # Production build
npm run preview    # Preview production build
```

Run backend and frontend in separate terminals. Frontend proxies `/api/*` to `http://localhost:3001`.

There is no lint step configured. No unit tests exist yet — Playwright (`@playwright/test`) is installed at the root for future E2E tests.

## Architecture

Full-stack ops dashboard: React + Vite frontend, Express + Node.js backend.

### Backend (`backend/`)

- **`server.js`** — Express entry point, mounts all route modules, listens on `PORT` (default 3001)
- **`routes/`** — One file per feature: `status.js`, `insertGL.js`, `dr.js`, `streamConfig.js`, `resetConnectors.js`
- **`lib/portainer.js`** — Lazy singleton Portainer API client (axios-based); reads stack env vars, updates them, restarts containers
- **`lib/kafka.js`** — KafkaJS admin client; deletes topics for the reset flow
- **`lib/jobs.js`** — In-memory `JobManager` singleton; tracks running jobs by UUID, streams events via SSE, auto-cleans after 10 minutes

### Frontend (`frontend/src/`)

- **`api.js`** — All fetch calls to the backend in one place
- **`App.jsx`** — Renders `Header` + the four feature panels
- **`components/`** — One component per feature: `InsertGL`, `DR`, `StreamConfig`, `ResetConnectors`, plus shared `LogViewer` and `StepProgress`
- No global state library; each component uses local React hooks

### Long-Running Operation Pattern

Every multi-step job follows this pattern:
1. Frontend POSTs to start the job → backend returns `{ jobId }`
2. Frontend opens an SSE connection to `/api/{feature}/stream/{jobId}`
3. Backend streams typed events: `log`, `step`, `status`, `connectors`
4. Frontend drives UI updates from the event stream

### Environment Variable Indirection

Backend env vars for Portainer keys use an indirection pattern: the env var's **value** is the name of the Portainer stack variable, not the actual data value. For example, `INSERT_G_L_FROM=gl_from_date` means the code reads `process.env.INSERT_G_L_FROM` to get `"gl_from_date"`, then uses that string as the key when reading/writing Portainer stack env vars.

See `backend/.env.example` for all required variables and their purpose.
