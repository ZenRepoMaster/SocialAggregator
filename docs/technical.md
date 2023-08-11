# Technical Reference

Implementation details, architectural decisions, database schema, and internal contracts for SocialAggregator.

---

## Table of Contents

1. [System Architecture](#system-architecture)
2. [Database Schema](#database-schema)
3. [Authentication & Security](#authentication--security)
4. [Ingestion Pipeline](#ingestion-pipeline)
5. [Provider Adapter Pattern](#provider-adapter-pattern)
6. [Caching Strategy](#caching-strategy)
7. [API Design](#api-design)
8. [Frontend Architecture](#frontend-architecture)
9. [Configuration & Environment](#configuration--environment)

---

## System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    Browser (React SPA)                          │
│  Vite dev proxy /api → localhost:3000  (development)           │
│  Nginx reverse proxy /api → backend   (production)             │
└───────────────────────┬─────────────────────────────────────────┘
                        │ HTTP/cookie
┌───────────────────────▼─────────────────────────────────────────┐
│                   NestJS API  :3000                             │
│                                                                 │
│  ┌──────────┐  ┌───────────┐  ┌──────────┐  ┌──────────────┐  │
│  │   Auth   │  │  Social   │  │  Posts   │  │  Ingestion   │  │
│  │ Module   │  │  Module   │  │  Module  │  │  Controller  │  │
│  └────┬─────┘  └─────┬─────┘  └────┬─────┘  └──────┬───────┘  │
│       │              │              │                │          │
│  ┌────▼──────────────▼──────────────▼────────────────▼───────┐  │
│  │                   Provider Registry                        │  │
│  │         Twitter  |  Reddit  |  LinkedIn                   │  │
│  └────────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌───────────────────┐          ┌──────────────────────────┐   │
│  │  SchedulerService │          │   IngestionProcessor     │   │
│  │  (@Cron 30 min)   │          │   (BullMQ WorkerHost)    │   │
│  └────────┬──────────┘          └───────────┬──────────────┘   │
└───────────┼────────────────────────────────┼────────────────────┘
            │ enqueue                         │ process
┌───────────▼─────────────────────────────────▼────────────────────┐
│                  Redis  :6379                                     │
│   BullMQ queues: ingestion-queue | ingestion-dlq                 │
│   Feed cache: feed:{userId}:* | search:{userId}:*               │
│   Distributed locks: lock:ingestion:{accountId}                  │
└──────────────────────────────┬────────────────────────────────────┘
                               │
┌──────────────────────────────▼────────────────────────────────────┐
│                 PostgreSQL  :5432                                  │
│        users | social_accounts | posts | ingestion_jobs           │
└───────────────────────────────────────────────────────────────────┘
```

### Module Map

| Module | Responsibility |
|---|---|
| `AuthModule` | Registration, login, logout, JWT strategy, `JwtAuthGuard` |
| `SocialModule` | OAuth initiation and callback, account CRUD |
| `PostsModule` | Feed query, search, upsert, cache invalidation |
| `IngestionModule` | BullMQ worker, job tracking, sync status |
| `ProvidersModule` | Provider registry + three provider implementations |
| `CacheModule` | Redis client, get/set/del/pattern-del, distributed lock |
| `SchedulerModule` | Cron job that enqueues all accounts every 30 minutes |
| `QueueModule` | BullMQ queue and DLQ definitions |
| `HealthModule` | `/api/health` and `/api/ready` via Terminus |

---

## Database Schema

### `users`

| Column | Type | Notes |
|---|---|---|
| `id` | UUID PK | auto-generated |
| `email` | varchar(255) UNIQUE | indexed |
| `password_hash` | text | bcrypt (12 rounds) |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | |

### `social_accounts`

| Column | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `user_id` | UUID FK → users | cascade delete |
| `provider` | enum | `twitter`, `reddit`, `linkedin` |
| `provider_account_id` | varchar(255) | unique per provider |
| `username` | varchar(255) | nullable |
| `display_name` | varchar(255) | nullable |
| `avatar_url` | text | nullable |
| `encrypted_access_token` | text | AES-256-GCM ciphertext |
| `encrypted_refresh_token` | text | nullable |
| `token_expires_at` | timestamptz | nullable |
| `sync_cursor` | text | provider-specific pagination cursor |
| `sync_status` | enum | `pending`, `syncing`, `idle`, `error`, `disconnected` |
| `last_synced_at` | timestamptz | nullable |
| `error_message` | text | nullable, last error |
| `oauth_state` | varchar(255) | CSRF state, cleared after callback |
| `code_verifier` | varchar(255) | PKCE verifier, cleared after callback |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | |

**Indexes:** `(provider, provider_account_id)` UNIQUE

### `posts`

| Column | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `social_account_id` | UUID FK → social_accounts | cascade delete |
| `provider` | enum | `twitter`, `reddit`, `linkedin` |
| `external_post_id` | varchar(255) | original ID from provider |
| `author` | varchar(255) | display name |
| `author_username` | varchar(255) | nullable, @handle |
| `author_avatar` | text | nullable |
| `content` | text | nullable, post body |
| `title` | text | nullable, used for Reddit titles |
| `media` | jsonb | `MediaItem[]` — images, videos |
| `published_at` | timestamptz | original post timestamp |
| `permalink` | text | canonical URL to original post |
| `engagement` | jsonb | `{ likes, reposts, comments, views, upvotes, downvotes, score }` |
| `raw_payload` | jsonb | full provider API response (not SELECTed by default) |
| `subreddit` | varchar(255) | nullable, Reddit only |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | |

**Indexes:**
- `(provider, external_post_id)` UNIQUE — enforces idempotency
- `(social_account_id, published_at)` — feed query: posts by account ordered by time
- `external_post_id` — fast lookup by external ID

**Upsert strategy:** On conflict on `(provider, external_post_id)`, the upsert updates mutable fields (`author`, `content`, `engagement`, etc.) while preserving `id` and `created_at`. This means re-running ingestion is always safe and never creates duplicates.

### `ingestion_jobs`

| Column | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `social_account_id` | UUID FK | |
| `bull_job_id` | varchar | BullMQ job ID |
| `status` | enum | `pending`, `running`, `completed`, `failed`, `dead` |
| `posts_ingested` | integer | nullable, set on completion |
| `error` | text | nullable, last error message |
| `attempts` | integer | retry count |
| `started_at` | timestamptz | |
| `completed_at` | timestamptz | nullable |

---

## Authentication & Security

### JWT in HTTP-only cookies

Tokens are issued as HTTP-only, `SameSite=Lax` cookies — inaccessible to JavaScript, which prevents XSS-based token theft. The cookie name is `access_token`.

The backend also accepts a `Bearer` token in the `Authorization` header, which is extracted first if present (used by Swagger and programmatic API access).

**Strategy implementation** (`jwt.strategy.ts`):
```typescript
// Extracts token from: 1. Authorization header, 2. access_token cookie
const fromCookie = ExtractJwt.fromExtractors([
  (req) => req?.cookies?.access_token,
]);
const fromHeader = ExtractJwt.fromAuthHeaderAsBearerToken();
```

The JWT payload contains `{ sub: userId, email }`. The `JwtAuthGuard` is applied globally and decorators like `@Public()` opt routes out.

### Token encryption (AES-256-GCM)

OAuth access and refresh tokens are never stored in plaintext. Before persisting, they pass through `encryption.util.ts`:

```typescript
// encrypt: returns "iv:authTag:ciphertext" as a single string
function encrypt(plaintext: string, hexKey: string): string

// decrypt: reverses the above
function decrypt(ciphertext: string, hexKey: string): string
```

The key is 32 bytes (64 hex chars) stored in `ENCRYPTION_KEY`. A unique 12-byte IV is generated per encryption call, so identical tokens produce different ciphertexts. The GCM auth tag ensures ciphertext integrity.

### PKCE (Twitter only)

Twitter's OAuth 2.0 implementation requires PKCE:

```
code_verifier  = cryptoRandomString(64)
code_challenge = base64url(sha256(code_verifier))
```

The `code_verifier` is stored on the `social_accounts` row before the redirect and sent in the token exchange. This prevents authorization code interception attacks.

### Password hashing

Passwords are hashed with bcrypt at cost factor 12 before storage. The `AuthService` uses `bcrypt.compare()` for login verification — plaintext passwords never touch the database.

### CSRF protection

The `state` parameter in OAuth flows is a cryptographically random value stored in the database before the redirect. The callback validates `state` matches before processing — this prevents CSRF attacks that inject a foreign authorization code.

---

## Ingestion Pipeline

### Flow overview

```
SchedulerService (cron)          Manual trigger (POST /api/sync/:id)
        │                                      │
        └──────────────┬───────────────────────┘
                       ▼
              BullMQ: ingestion-queue
                  (concurrency: 5)
                       │
                       ▼
           IngestionProcessor.process()
                       │
           ┌───────────▼────────────┐
           │ Acquire Redis lock     │ ← prevents concurrent ingestion per account
           │ lock:ingestion:{id}    │
           └───────────┬────────────┘
                       │
           ┌───────────▼────────────┐
           │ Decrypt access token   │ ← AES-256-GCM
           │ Get provider from      │
           │ ProviderRegistry       │
           └───────────┬────────────┘
                       │
           ┌───────────▼────────────┐
           │ provider.fetchPosts()  │ ← up to 5 pages, 25 posts/page
           │ (with cursor)          │
           └───────────┬────────────┘
                       │
           ┌───────────▼────────────┐
           │ postsService.upsert()  │ ← ON CONFLICT DO UPDATE
           └───────────┬────────────┘
                       │
           ┌───────────▼────────────┐
           │ Invalidate feed cache  │ ← delPattern feed:{userId}:*
           │ Update syncCursor      │
           │ Set syncStatus = IDLE  │
           └───────────┬────────────┘
                       │
           ┌───────────▼────────────┐
           │ Release Redis lock     │
           └────────────────────────┘
```

### Retry and dead-letter

BullMQ is configured with 5 attempts and exponential backoff. On each failure, `IngestionProcessor.onFailed()` checks whether retries are exhausted and moves the job data to the `ingestion-dlq`. The DLQ retains failed jobs indefinitely for inspection.

### Cursor-based sync

Each `SocialAccount` stores a `syncCursor` — a provider-specific opaque string (e.g. a tweet ID, Reddit `after` token, or LinkedIn timestamp). After each successful page fetch, the cursor is advanced. This allows incremental syncs: subsequent runs only fetch posts newer than the cursor.

---

## Provider Adapter Pattern

### Interface

```typescript
// backend/src/providers/social-provider.interface.ts
export interface FetchPostsResult {
  posts: Partial<Post>[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface ISocialProvider {
  getAuthorizationUrl(state: string, codeVerifier?: string): string;
  exchangeCode(code: string, codeVerifier?: string): Promise<{
    accessToken: string;
    refreshToken?: string;
    expiresIn?: number;
    providerAccountId: string;
    username?: string;
    displayName?: string;
    avatarUrl?: string;
  }>;
  fetchPosts(accessToken: string, cursor?: string, limit?: number): Promise<FetchPostsResult>;
  refreshAccessToken?(refreshToken: string): Promise<{ accessToken: string; expiresIn?: number }>;
}
```

### Registry

`ProviderRegistry` is a NestJS injectable that holds a `Map<SocialProvider, ISocialProvider>`. It is populated in its constructor with the three concrete implementations:

```typescript
// provider.registry.ts
constructor(twitter: TwitterProvider, reddit: RedditProvider, linkedin: LinkedInProvider) {
  this.providers.set(SocialProvider.TWITTER, twitter);
  this.providers.set(SocialProvider.REDDIT, reddit);
  this.providers.set(SocialProvider.LINKEDIN, linkedin);
}

get(provider: SocialProvider): ISocialProvider {
  const impl = this.providers.get(provider);
  if (!impl) throw new Error(`No provider registered for ${provider}`);
  return impl;
}
```

The `IngestionProcessor` calls `providerRegistry.get(account.provider)` — it never imports `TwitterProvider` directly. This isolates provider failures and makes the core pipeline provider-agnostic.

### Adding a new provider

1. Create `src/providers/<name>/<name>.provider.ts` implementing `ISocialProvider`
2. Inject it into `ProviderRegistry` constructor and register it in the map
3. Add the enum value to `SocialProvider` in `src/common/enums.ts`
4. Add a TypeORM migration to add the new value to the `provider` postgres enum column
5. Add OAuth env vars to `.env`

No other files need to change.

---

## Caching Strategy

### Feed cache

| Key pattern | TTL | Invalidated by |
|---|---|---|
| `feed:{userId}:{queryJson}` | 60s | Successful ingestion for any of the user's accounts |
| `search:{userId}:{queryJson}` | 120s | Successful ingestion for any of the user's accounts |

The query JSON is the serialized `FeedQueryDto` object, so different filter combinations have independent cache entries.

### Cache invalidation

After a successful ingestion job completes, `PostsService.invalidateFeedCache(userId)` calls Redis `KEYS feed:{userId}:*` and `KEYS search:{userId}:*` and deletes all matching keys. This is a pattern delete — it clears all filter combinations for the user at once.

### Distributed lock

Before processing each account, the ingestion worker acquires a Redis lock:
```
SET lock:ingestion:{accountId} 1 EX 120 NX
```

If the lock is already held (another job is running for the same account), the new job exits immediately without processing. The lock is released in a `finally` block to prevent deadlocks.

---

## API Design

### Pagination protocol

All list endpoints use cursor-based pagination. The cursor is the `id` of the last item in the previous page.

**Request:** `GET /api/posts?limit=20&cursor={postId}`

**Response:**
```json
{
  "data": [...],
  "nextCursor": "uuid-of-last-item-or-null",
  "hasMore": true
}
```

The backend resolves the cursor ID to a `publishedAt` timestamp and queries `WHERE publishedAt < cursorDate ORDER BY publishedAt DESC`. This is stable even as new posts are inserted (unlike offset-based pagination, which can skip or repeat items).

### Error format

All errors follow the NestJS default exception format, emitted by the global `HttpExceptionFilter`:

```json
{
  "statusCode": 400,
  "message": "Email already registered",
  "error": "Bad Request",
  "timestamp": "2026-08-10T12:00:00.000Z",
  "path": "/api/auth/register"
}
```

### Request logging

The `LoggingInterceptor` wraps every request and logs:
- Method and path
- Status code
- Duration in milliseconds
- A correlation ID (from `X-Request-ID` header or auto-generated UUID)

---

## Frontend Architecture

### State management

| State | Store | Notes |
|---|---|---|
| Authenticated user | Zustand (`auth.store.ts`) | Persisted to `localStorage` via `persist` middleware |
| Server data (posts, accounts) | TanStack Query | Cached, refetched on window focus |
| Toast notifications | Zustand (`toast.store.ts`) | Ephemeral, not persisted |

### Data fetching

All API calls go through the Axios instance in `services/api.ts`:
- `baseURL: '/api'` — relative, so Vite's dev proxy routes to `localhost:3000`
- `withCredentials: true` — sends the HTTP-only cookie with every request
- Response interceptor — catches `401` globally and redirects to `/login`

TanStack Query wraps all server calls for caching, loading states, and background refetch. Infinite scroll in `FeedPage` and `SearchPage` uses `useInfiniteQuery` with the `nextCursor` from each page response as the `pageParam` for the next fetch.

### Infinite scroll

`react-intersection-observer` watches a sentinel element at the bottom of the post list. When it enters the viewport, the query's `fetchNextPage()` is called. `hasMore` from the API response determines whether the sentinel is rendered at all.

### Routing

React Router v6. Two guard components in `App.tsx`:
- `RequireAuth` — redirects unauthenticated users to `/login`
- `RequireGuest` — redirects authenticated users away from `/login` and `/register`

On app load, if `isAuthenticated` is true in the persisted store, `App.tsx` calls `GET /api/auth/me` to validate the cookie is still live. If it fails (401), the store is cleared.

---

## Configuration & Environment

The backend uses NestJS `ConfigModule` with `Joi` validation. The app will refuse to start if required variables are missing or malformed. Validation schema is defined in `src/config/config.module.ts`.

The `.env` file must be present in the `backend/` directory when running with `ts-node` (NestJS resolves relative to `process.cwd()`). When using Docker, the file is mounted at the container root.

**Generating cryptographic values:**

```bash
# JWT_SECRET (64-char hex)
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"

# ENCRYPTION_KEY (exactly 64-char hex = 32 bytes for AES-256)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
