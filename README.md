# Roommate Matchmaking & Lifestyle Compatibility Platform

A peer-to-peer roommate discovery and lifestyle compatibility platform.

## Architecture

**Modular monolith** for MVP.

```
roommate-platform/
├── backend/          # Node.js + Express + Prisma + PostgreSQL
├── frontend/         # React + Vite + Tailwind CSS
└── package.json      # Workspace root
```

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS |
| Backend | Node.js 20, Express |
| Database | PostgreSQL, Prisma ORM |
| Cache / Rate limits | Redis |
| Realtime | Socket.IO |
| Auth | JWT (access + refresh), bcrypt |
| Testing | Jest, Supertest, Vitest, Playwright |

## Getting Started

### Prerequisites
- Node.js ≥ 20
- PostgreSQL running locally or via managed service
- Redis running locally or via managed service

### Setup

```bash
# 1. Install all dependencies
npm install

# 2. Configure environment
cp backend/.env.example backend/.env
# Edit backend/.env with your DB and Redis credentials

# 3. Run database migrations
cd backend && npx prisma migrate dev --name init

# 4. Start development servers
npm run dev:backend   # API on http://localhost:3001
npm run dev:frontend  # UI  on http://localhost:5173
```

## Stages

| Stage | Scope | Status |
|---|---|---|
| 1 — Foundation | Repo scaffold, Prisma schema, error handling, logging | ✅ |
| 2 — Auth | Register, verify, login, JWT sessions, recovery | ⬜ |
| 3 — Profiles | Profile, lifestyle, schedule, budget, location | ⬜ |
| 4 — Matching | Scoring engine, filters, paginated discovery | ⬜ |
| 5 — Connections & Chat | State machine, contact consent, Socket.IO | ⬜ |
| 6 — Groups & Safety | Groups, pairwise scoring, block/report, admin | ⬜ |

## Documents

- [`PRD`](docs/Roommate_Matchmaking_PRD.md)
- [`TRD`](docs/Roommate_Matchmaking_TRD.md)
