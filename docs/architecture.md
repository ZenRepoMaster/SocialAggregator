# Architecture Overview

For the full implementation deep-dive see [technical.md](./technical.md). For step-by-step user journeys see [user-flows.md](./user-flows.md).

---

## System Diagram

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
│  │  (@Cron 30 min)   │─enqueue─►│   (BullMQ WorkerHost)    │   │
│  └───────────────────┘          └───────────┬──────────────┘   │
└───────────────────────────────────────────┬─┼────────────────────┘
                                            │ │
┌───────────────────────────────────────────▼─▼────────────────────┐
│                  Redis  :6379                                     │
│   BullMQ queues: ingestion-queue | ingestion-dlq                 │
│   Feed cache: feed:{userId}:* (60s TTL)                         │
│   Search cache: search:{userId}:* (120s TTL)                    │
│   Distributed locks: lock:ingestion:{accountId}                  │
└──────────────────────────────┬────────────────────────────────────┘
                               │
┌──────────────────────────────▼────────────────────────────────────┐
│                 PostgreSQL  :5432                                  │
│        users | social_accounts | posts | ingestion_jobs           │
└───────────────────────────────────────────────────────────────────┘
```

---

## Key Design Principles

### Provider isolation

Each social platform lives in its own class implementing `ISocialProvider`. The `IngestionProcessor`, `SchedulerService`, and `SocialService` only know about the interface — never about Twitter, Reddit, or LinkedIn directly. A failure in one provider does not affect the others. Adding a new provider requires no changes to core logic. See [ADR-002](./adr/002-provider-adapter-pattern.md).

### Idempotency

Posts are upserted using `ON CONFLICT (provider, external_post_id) DO UPDATE`. Re-running ingestion any number of times will never create duplicates and will update engagement metrics on existing posts. Ingestion jobs are deduplicated using a Redis distributed lock (`SET NX EX`) per account.

### Cache invalidation

Feed and search results are cached in Redis with explicit TTLs. On successful ingestion, `PostsService.invalidateFeedCache()` pattern-deletes all cache keys for that user — ensuring the next request sees fresh posts without waiting for TTL expiry.

### Token security

OAuth access and refresh tokens are encrypted with AES-256-GCM before being written to PostgreSQL. A unique IV is generated per encryption call. The encryption key lives only in the environment — it never touches the database or response payloads. See [ADR-003](./adr/003-auth-strategy.md).

---

## Data Flow: New Post Appears

```
Provider API (Twitter / Reddit / LinkedIn)
  │
  ▼ provider.fetchPosts(accessToken, cursor, 25)
IngestionProcessor (BullMQ worker)
  │  normalize to Post schema
  │  postsService.upsertPosts()  ─── ON CONFLICT DO UPDATE ──► PostgreSQL
  │  invalidateFeedCache()        ─── delPattern ──────────────► Redis
  │  update syncCursor on SocialAccount
  │
  ▼ (next request from browser)
GET /api/posts
  ├── cache hit  ─────────────────────────────────────────────► return
  └── cache miss ─── QueryBuilder ──────────────────────────► PostgreSQL
                  └── cache result (60s) ────────────────────► Redis
                  └── return paginated posts to browser
```

---

## Further Reading

| Document | Contents |
|---|---|
| [technical.md](./technical.md) | Database schema, security model, ingestion pipeline detail, API design |
| [user-flows.md](./user-flows.md) | Step-by-step user journeys with API calls |
| [ADR-001](./adr/001-queue-technology.md) | BullMQ vs SQS decision |
| [ADR-002](./adr/002-provider-adapter-pattern.md) | Provider adapter pattern rationale |
| [ADR-003](./adr/003-auth-strategy.md) | JWT + HTTP-only cookie auth decision |
