# ADR-003: Authentication — JWT via HTTP-Only Cookies

## Status
Accepted

## Context
The API needs secure session management. Options: JWT in localStorage, JWT in HTTP-only cookies, or server-side sessions.

## Decision
Use **JWT stored in HTTP-only, Secure, SameSite cookies**.

## Rationale
- HTTP-only cookies are not accessible to JavaScript, preventing XSS token theft
- SameSite=Strict mitigates CSRF on production
- JWT is stateless — no server-side session storage needed
- Bearer token also accepted for programmatic API access (Swagger, mobile clients)

## Trade-offs
- Token revocation requires a blocklist (Redis-based, not yet implemented)
- Logout only clears the cookie — a stolen token remains valid until expiry (7d TTL is a deliberate trade-off)

## Mitigation
Short-lived access tokens (configurable via `JWT_EXPIRES_IN`) reduce the stolen-token window. Refresh token rotation can be added later.
