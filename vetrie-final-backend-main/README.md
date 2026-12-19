# VETRIE Backend API

Production-ready Node.js + Express + MongoDB + Redis backend for the VETRIE School ERP platform.

## Stack

- **Express 5** — REST API
- **MongoDB** — primary data store (connection pooling, indexed queries)
- **Redis** — rate limiting, JWT refresh tokens, response caching
- **JWT** — access tokens (15m) + httpOnly refresh cookies (7d)
- **bcrypt** — password hashing (12 rounds)
- **Helmet, CORS, HPP, mongo-sanitize** — security hardening

## Security features

| Feature | Implementation |
|---------|----------------|
| Authentication | JWT access + refresh token rotation |
| Authorization | Role-based + tenant-scoped data isolation |
| Rate limiting | Redis-backed global, auth, and per-user API limits |
| Input validation | Zod schemas on auth endpoints |
| Password security | bcrypt with configurable rounds |
| Token revocation | Redis blacklist on logout |
| HTTP security | Helmet, HPP, CORS whitelist, 1MB body limit |
| Caching | Redis GET cache with auto-invalidation on writes |

## High-traffic readiness

- MongoDB connection pool (5–50 connections)
- Redis caching for list/stats endpoints
- Gzip compression on all responses
- Optional **cluster mode** (`CLUSTER_MODE=true`) to fork workers per CPU core
- Indexed queries on `tenantId`, `schoolId`, `status`, dates

## Quick start

### Prerequisites

- Node.js 20+
- MongoDB running on `localhost:27017`
- Redis running on `localhost:6379`

```bash
# From project root
cd backend
cp .env.example .env
npm install
npm run seed    # seed database from frontend mock data
npm run dev     # start API on http://localhost:5000
```

### Frontend

```bash
# From project root
cp frontend/.env.example frontend/.env
npm run dev:all   # starts both frontend + backend
```

Or from `frontend/` directory: `npm run dev`

## API base URL

`http://localhost:5000/api`

### Health check

`GET /api/health`

### Auth

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/auth/login` | Login with email/password |
| POST | `/auth/refresh` | Refresh access token (cookie) |
| POST | `/auth/logout` | Logout + revoke tokens |
| GET | `/auth/me` | Current user profile |

### Demo accounts

| Email | Password | Role |
|-------|----------|------|
| superadmin@mbw.in | Superadmin@123 | Super Admin |
| admin@mbw.in | Admin@123 | Admin |
| dileep.kumar@school.edu | Teacher@123 | Teacher |
| hr@mbw.in | Hr@123 | HR |
| principal@mbw.in | Principal@123 | Principal |
| hod@mbw.in | Hod@123 | HOD |

All CRUD endpoints are under `/api/{module}/{resource}` with tenant scoping via JWT + `X-Tenant-Id` header.

To create only missing demo authentication accounts and roles in development without replacing existing data, run `npm run seed:auth`. The full `npm run seed` command replaces the demo collections.

## Production

```bash
npm run build
CLUSTER_MODE=true npm run start:cluster
```

Set strong `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` (64+ random chars) in production.
