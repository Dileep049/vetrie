# Vetriea Eduverse Frontend
React 18 + Vite + TypeScript + Tailwind v4 Vetriea Eduverse UI.

## Setup
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Open **http://localhost:5173**

## Environment

| Variable | Default |
|----------|---------|
| `VITE_API_BASE_URL` | `http://localhost:5000/api` |

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server |
| `npm run build` | Production build |
| `npm run preview` | Preview production build |
| `npm run test` | Run Vitest suite |
| `npm run lint` | Oxlint |

## API

The frontend connects to the backend API. Start the backend first (see `../backend/README.md`).
