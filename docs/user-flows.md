# User Flows

Key journeys through the SocialAggregator application, documenting both the UI steps and the underlying API calls.

---

## 1. Registration

A new user creates an account.

**UI path:** `/register`

**Steps:**
1. User enters email and password on the Register page
2. Client calls `POST /api/auth/register` with `{ email, password }`
3. Backend hashes the password with bcrypt, creates a `users` record, and returns `{ user, token }`
4. Client stores the user object in Zustand (persisted to localStorage) and sets `isAuthenticated = true`
5. App navigates to `/feed`

**API:**
```
POST /api/auth/register
Body: { "email": "user@example.com", "password": "SecurePass123!" }

Response 201:
{
  "user": { "id": "uuid", "email": "...", "createdAt": "...", "updatedAt": "..." },
  "token": "eyJ..."
}
```

**Error cases:**
- `409 Conflict` — email already registered
- `400 Bad Request` — invalid email format or password too short

---

## 2. Login

A returning user signs in.

**UI path:** `/login`

**Steps:**
1. User enters email and password on the Login page
2. Client calls `POST /api/auth/login`
3. Backend validates credentials and returns a JWT in an HTTP-only cookie (`access_token`) plus the response body
4. Client stores the user in Zustand and navigates to `/feed`
5. All subsequent API calls automatically include the cookie; the interceptor handles 401s by redirecting to `/login`

**API:**
```
POST /api/auth/login
Body: { "email": "user@example.com", "password": "SecurePass123!" }

Response 200:
Set-Cookie: access_token=eyJ...; HttpOnly; SameSite=Lax; Path=/

{
  "user": { "id": "uuid", "email": "..." },
  "token": "eyJ..."
}
```

**Session persistence:** The Zustand store is persisted to `localStorage`. On page reload, if `isAuthenticated` is true, `App.tsx` calls `GET /api/auth/me` to verify the cookie is still valid. If it returns 401 the store is cleared and the user is redirected to login.

---

## 3. Connecting a Social Account (OAuth)

A user links a Twitter, Reddit, or LinkedIn account.

**UI path:** `/accounts`

**Steps:**

1. User clicks a provider card (e.g. "X / Twitter")
2. The frontend navigates the browser to `GET /api/social/twitter/connect` (the connect URL is a direct link, not an AJAX call, so the browser follows the redirect)
3. **Backend — initiate:**
   - Generates a PKCE `code_verifier` + `code_challenge` (SHA-256 hash, Twitter only)
   - Generates a random `state` token (CSRF protection)
   - Persists `state` and `code_verifier` to the `social_accounts` record (or creates a pending record)
   - Returns `302 Found` → Twitter's authorization URL
4. **Browser — authorization:** The user is sent to the provider's consent screen (e.g. `https://x.com/i/oauth2/authorize?...`). They approve the app.
5. **Provider — callback:** The provider redirects back to `GET /api/social/twitter/callback?code=...&state=...`
6. **Backend — exchange:**
   - Validates `state` matches what was stored (CSRF check)
   - Exchanges the `code` for `access_token` + `refresh_token` using the provider's token endpoint
   - Encrypts both tokens with AES-256-GCM before storing
   - Fetches the user's profile from the provider to populate `username`, `displayName`, `avatarUrl`
   - Saves the `SocialAccount` record with `syncStatus = PENDING`
   - Enqueues an ingestion job immediately so the first sync begins right away
7. **Browser:** Redirected back to `http://localhost:5173/accounts?connected=twitter`
8. **Frontend:** Detects the query param, shows a success toast, refreshes the accounts list

**PKCE detail (Twitter only):**
```
code_verifier  = random 64-byte hex string
code_challenge = base64url(sha256(code_verifier))

Authorization URL includes: code_challenge + code_challenge_method=S256
Token exchange includes: code_verifier (proves the same client initiated the flow)
```

**Reddit/LinkedIn** use standard auth code flow without PKCE.

---

## 4. Viewing the Unified Feed

A user views aggregated posts from all connected accounts.

**UI path:** `/feed`

**Steps:**
1. On mount, `FeedPage` calls `GET /api/posts?limit=20`
2. The backend checks the Redis cache with key `feed:{userId}:{queryParams}`
   - Cache hit → returns cached result immediately
   - Cache miss → queries PostgreSQL, caches the result for 60s
3. Posts are displayed as cards showing: provider icon, author, content, engagement metrics, permalink
4. As the user scrolls to the bottom, `react-intersection-observer` triggers the next page: `GET /api/posts?limit=20&cursor={lastPostId}`
5. The cursor is the ID of the last post in the current page; the backend finds that post's `publishedAt` and returns all posts with an earlier timestamp

**Filtering:**
- Platform chips (X / Twitter, Reddit, LinkedIn) add `?provider=twitter` etc.
- Date pickers add `?from=2026-01-01&to=2026-08-01`
- Filters reset the cursor and refetch from the top

**API:**
```
GET /api/posts?limit=20&provider=twitter&from=2026-01-01

Response 200:
{
  "data": [ { post }, { post }, ... ],
  "nextCursor": "post-uuid-or-null",
  "hasMore": true
}
```

---

## 5. Searching Posts

A user finds specific content across all connected accounts.

**UI path:** `/search`

**Steps:**
1. User types a query into the search bar (debounced 400ms)
2. Client calls `GET /api/posts/search?q=machine+learning&limit=20`
3. Backend executes a PostgreSQL full-text search:
   ```sql
   WHERE to_tsvector('english', content || ' ' || title) @@ plainto_tsquery('english', :q)
      OR author ILIKE '%query%'
   ```
4. Results are cached for 120s (search results change less frequently than feed)
5. Platform and date filters narrow results further

**API:**
```
GET /api/posts/search?q=machine+learning&provider=linkedin

Response 200:
{
  "data": [ { post }, ... ],
  "nextCursor": null,
  "hasMore": false
}
```

---

## 6. Manual Sync

A user triggers an immediate sync for a specific account.

**UI path:** `/accounts` → sync button on a connected account card

**Steps:**
1. User clicks the sync icon on an account card
2. Client calls `POST /api/sync/{accountId}`
3. Backend adds a job to the BullMQ `ingestion-queue` and returns `202 Accepted`
4. The `IngestionProcessor` worker picks up the job (concurrency: 5):
   - Acquires a Redis distributed lock for the account (prevents duplicate concurrent ingestion)
   - Decrypts the stored access token
   - Calls the provider's `fetchPosts()` up to 5 pages
   - Upserts posts via `ON CONFLICT (provider, external_post_id) DO UPDATE`
   - Invalidates the Redis feed cache for the user
   - Releases the lock and updates `syncStatus` to `IDLE`
5. Client polls `GET /api/sync/{accountId}/status` every few seconds to show progress

**API:**
```
POST /api/sync/{accountId}
Response 202: { "message": "Sync queued", "jobId": "..." }

GET /api/sync/{accountId}/status
Response 200:
{
  "account": { "syncStatus": "syncing", "lastSyncedAt": "...", "errorMessage": null },
  "recentJobs": [
    { "id": "...", "status": "running", "startedAt": "...", "postsIngested": null }
  ]
}
```

**Automatic sync:** The `SchedulerService` enqueues all accounts with a BullMQ job every 30 minutes. This uses the same `IngestionProcessor` and is entirely transparent to the user.

---

## 7. Disconnecting an Account

A user removes a connected social account.

**UI path:** `/accounts` → disconnect button on an account card

**Steps:**
1. User clicks "Disconnect" and confirms
2. Client calls `DELETE /api/social/accounts/{accountId}`
3. Backend soft-verifies ownership (account must belong to the authenticated user) then hard-deletes the record
4. TypeORM cascade deletes all `posts` linked to that account
5. The feed cache is invalidated
6. Client removes the account from the list and shows a success toast

**Note:** Disconnecting does not revoke the OAuth token at the provider level — the user should do that in their provider's app settings if needed.

---

## 8. Logout

**UI path:** Sidebar → "Sign out"

**Steps:**
1. Client calls `POST /api/auth/logout`
2. Backend clears the `access_token` cookie by setting it to expire immediately
3. Client clears the Zustand store (`user = null`, `isAuthenticated = false`)
4. App navigates to `/login`

The JWT remains technically valid until its `exp` claim (default 7 days). The cookie being cleared means the browser will not send it, effectively ending the session. See [ADR-003](./adr/003-auth-strategy.md) for the trade-off discussion.
