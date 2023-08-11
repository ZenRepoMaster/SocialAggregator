# SocialAggregator

A production-grade social media aggregation platform that pulls content from X/Twitter, Reddit, and LinkedIn into a single unified, searchable feed.

Accounts are connected via OAuth 2.0. Posts are fetched asynchronously through a BullMQ queue, stored in PostgreSQL, served with Redis caching, and displayed in a responsive React UI with infinite scroll.

---

## Features

- **OAuth 2.0 with PKCE** — secure account connection for Twitter, Reddit, and LinkedIn
- **AES-256-GCM token encryption** — OAuth tokens are encrypted at rest; never returned to the frontend
- **Async ingestion pipeline** — BullMQ queue with retries, exponential backoff, and dead-letter queue
- **Idempotent upserts** — duplicate posts are never created; re-runs safely update existing posts
- **Distributed locking** — Redis locks prevent concurrent ingestion for the same account
- **Cursor-based pagination** — efficient infinite scroll without offset drift
- **Redis feed cache** — feed responses cached for 60s, explicitly invalidated on sync
- **Full-text search** — PostgreSQL `tsvector`/`plainto_tsquery` across post content and titles
- **Automatic scheduler** — syncs all connected accounts every 30 minutes via cron
- **Provider adapter pattern** — add a new platform by implementing one interface; no core changes required
- **Health checks** — `/api/health` and `/api/ready` for infrastructure monitoring
- **Structured logging** — Winston JSON logs with request IDs and correlation
- **Dark UI** — React 18 + TailwindCSS with platform filter chips, date range pickers, and toast notifications

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite, TailwindCSS, TanStack Query, Zustand |
| Backend | NestJS 10, TypeScript, Passport.js, TypeORM |
| Database | PostgreSQL 16 |
| Cache / Queue | Redis 7, BullMQ |
| Authentication | JWT in HTTP-only cookies (Bearer token also accepted) |
| Infrastructure | Docker, Docker Compose, Nginx |
| CI/CD | GitHub Actions |

---

## Quick Start (Docker Compose)

```bash
# 1. Clone and configure
cp .env.example .env
# Fill in OAuth credentials and generate secrets (see Environment Variables below)

# 2. Start everything
docker compose up -d

# 3. Open the app
open http://localhost:5173

# 4. Swagger API docs
open http://localhost:3000/api/docs
```

---

## Local Development (without Docker)

### Prerequisites

- Node.js 20+
- PostgreSQL 16 running locally
- Redis 7 running locally

### 1. Configure environment

```bash
cp .env.example .env
# Edit .env — set POSTGRES_HOST=localhost, REDIS_HOST=localhost, and your secrets

# Copy .env into the backend directory (NestJS reads from its CWD)
cp .env backend/.env
```

### 2. Create the database

```bash
psql -U <your-pg-user> -d template1 -c "CREATE DATABASE social_aggregator;"
```

### 3. Start the backend

```bash
cd backend
npm install
npx ts-node -r tsconfig-paths/register src/main.ts
# API available at http://localhost:3000
# Swagger docs at http://localhost:3000/api/docs
```

### 4. Start the frontend (separate terminal)

```bash
cd frontend
npm install
npm run dev
# App available at http://localhost:5173
```

---

## OAuth Credential Setup

OAuth requires a registered app on each platform. The redirect URIs below must be registered exactly as shown.

### X / Twitter

1. Go to [developer.twitter.com](https://developer.twitter.com) → create a project and app
2. Enable **OAuth 2.0** (not OAuth 1.0a)
3. Set callback URL: `http://localhost:3000/api/social/twitter/callback`
4. Copy the **Client ID** and **Client Secret**

```env
TWITTER_CLIENT_ID=your_client_id
TWITTER_CLIENT_SECRET=your_client_secret
TWITTER_CALLBACK_URL=http://localhost:3000/api/social/twitter/callback
```

### Reddit

1. Go to [reddit.com/prefs/apps](https://www.reddit.com/prefs/apps) → create app
2. Choose type **web app**
3. Set redirect URI: `http://localhost:3000/api/social/reddit/callback`
4. Copy the **client ID** (shown under the app name) and **secret**

```env
REDDIT_CLIENT_ID=your_client_id
REDDIT_CLIENT_SECRET=your_client_secret
REDDIT_CALLBACK_URL=http://localhost:3000/api/social/reddit/callback
REDDIT_USER_AGENT=SocialAggregator/1.0
```

### LinkedIn

1. Go to [linkedin.com/developers](https://www.linkedin.com/developers/) → create app
2. Under **Auth**, add redirect URL: `http://localhost:3000/api/social/linkedin/callback`
3. Enable scopes: `r_liteprofile`, `r_emailaddress`, `w_member_social`
4. Copy the **Client ID** and **Client Secret**

```env
LINKEDIN_CLIENT_ID=your_client_id
LINKEDIN_CLIENT_SECRET=your_client_secret
LINKEDIN_CALLBACK_URL=http://localhost:3000/api/social/linkedin/callback
```

After updating `.env` and `backend/.env`, restart the backend. No code changes are needed.

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `POSTGRES_HOST` | Yes | PostgreSQL hostname |
| `POSTGRES_PORT` | Yes | PostgreSQL port (default: 5432) |
| `POSTGRES_USER` | Yes | Database user |
| `POSTGRES_PASSWORD` | Yes | Database password |
| `POSTGRES_DB` | Yes | Database name |
| `REDIS_HOST` | Yes | Redis hostname |
| `REDIS_PORT` | Yes | Redis port (default: 6379) |
| `REDIS_PASSWORD` | No | Redis password (leave blank if none) |
| `JWT_SECRET` | Yes | Min 32 chars — signs authentication tokens |
| `JWT_EXPIRES_IN` | Yes | Token lifetime, e.g. `7d` |
| `ENCRYPTION_KEY` | Yes | 64 hex chars (32 bytes) — encrypts OAuth tokens at rest |
| `TWITTER_CLIENT_ID` | For Twitter | Twitter OAuth 2.0 client ID |
| `TWITTER_CLIENT_SECRET` | For Twitter | Twitter OAuth 2.0 client secret |
| `REDDIT_CLIENT_ID` | For Reddit | Reddit app client ID |
| `REDDIT_CLIENT_SECRET` | For Reddit | Reddit app secret |
| `LINKEDIN_CLIENT_ID` | For LinkedIn | LinkedIn app client ID |
| `LINKEDIN_CLIENT_SECRET` | For LinkedIn | LinkedIn app client secret |

**Generating secrets:**

```bash
# JWT_SECRET
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"

# ENCRYPTION_KEY (must be exactly 64 hex chars)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## API Reference

Full interactive docs available at `/api/docs` (Swagger UI) when the backend is running.

### Authentication

```
POST /api/auth/register   Register with email + password
POST /api/auth/login      Login — sets HTTP-only JWT cookie
POST /api/auth/logout     Clear session cookie
GET  /api/auth/me         Return the authenticated user
```

### Social Accounts

```
GET    /api/social/accounts              List all connected accounts
GET    /api/social/:provider/connect     Initiate OAuth (browser redirect)
GET    /api/social/:provider/callback    OAuth callback (handled by backend)
DELETE /api/social/accounts/:id         Disconnect an account
```

Supported `:provider` values: `twitter`, `reddit`, `linkedin`

### Posts

```
GET /api/posts          Aggregated feed (cursor-paginated)
GET /api/posts/search   Full-text search across posts
```

Query parameters for both:

| Parameter | Type | Description |
|---|---|---|
| `limit` | number | Results per page (default: 20, max: 100) |
| `cursor` | string | Post ID to paginate from |
| `provider` | string | Filter by `twitter`, `reddit`, or `linkedin` |
| `accountId` | string | Filter by a specific connected account |
| `from` | ISO date | Start of date range |
| `to` | ISO date | End of date range |
| `q` | string | Search query (search endpoint only) |

### Sync

```
POST /api/sync/:accountId         Trigger a manual sync for an account
GET  /api/sync/:accountId/status  Sync status and recent job history
```

### Health

```
GET /api/health   Deep health check (database + Redis connectivity)
GET /api/ready    Liveness probe
```

---

## Running Tests

```bash
cd backend

npm test              # unit tests (Jest)
npm run test:cov      # unit tests with coverage report
npm run test:e2e      # end-to-end tests
```

---

## Adding a New Provider

The provider adapter pattern makes this a five-step process with no changes to core logic:

1. Create `backend/src/providers/<name>/<name>.provider.ts` implementing `ISocialProvider`
2. Register it in `ProviderRegistry` constructor (`backend/src/providers/provider.registry.ts`)
3. Add the enum value to `SocialProvider` in `backend/src/common/enums.ts`
4. Write a TypeORM migration for the new enum value
5. Add OAuth credentials to `.env`

`IngestionProcessor`, `SchedulerService`, `SocialService`, and `PostsService` require no changes.

See [docs/technical.md](./docs/technical.md#provider-adapter-pattern) for the full interface contract.

---

## Project Structure

```
SocialAggregator/
├── backend/
│   ├── src/
│   │   ├── auth/           JWT auth, guards, strategies, user entity
│   │   ├── social/         OAuth connection management, social account entity
│   │   ├── posts/          Feed, search, upsert, cursor pagination
│   │   ├── ingestion/      BullMQ worker, distributed lock, job tracking
│   │   ├── providers/      Twitter, Reddit, LinkedIn adapters + registry
│   │   ├── cache/          Redis service (get/set/del/lock)
│   │   ├── scheduler/      Cron-based automatic sync
│   │   ├── queue/          BullMQ queue and DLQ configuration
│   │   ├── health/         Health check endpoints
│   │   └── common/         Enums, filters, interceptors, encryption util
│   ├── migrations/         TypeORM migration files
│   └── test/               Unit and E2E test suites
├── frontend/
│   └── src/
│       ├── pages/          Dashboard, Feed, Search, Accounts, Login, Register
│       ├── components/     PostCard, FeedFilters, Sidebar, Toaster, Spinner
│       ├── hooks/          useForm, useDebounce
│       ├── services/       Axios API client with interceptors
│       ├── store/          Zustand auth store (persisted)
│       └── types/          Shared TypeScript interfaces
├── docs/
│   ├── architecture.md     System diagram and data flow
│   ├── technical.md        Implementation deep-dive
│   ├── user-flows.md       Key user journeys
│   └── adr/                Architecture Decision Records
├── infrastructure/
│   └── nginx/              Nginx reverse proxy config
├── .github/workflows/      GitHub Actions CI/CD
└── docker-compose.yml
```

---

## Documentation

- [Architecture](./docs/architecture.md) — system diagram, data flow, component overview
- [Technical Reference](./docs/technical.md) — implementation details, database schema, security model
- [User Flows](./docs/user-flows.md) — step-by-step user journeys with API calls
- [ADR-001: Queue Technology](./docs/adr/001-queue-technology.md)
- [ADR-002: Provider Adapter Pattern](./docs/adr/002-provider-adapter-pattern.md)
- [ADR-003: Auth Strategy](./docs/adr/003-auth-strategy.md)
