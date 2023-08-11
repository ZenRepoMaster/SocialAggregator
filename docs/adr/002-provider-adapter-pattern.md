# ADR-002: Provider Adapter Pattern

## Status
Accepted

## Context
The system must support multiple social media providers (Twitter, Reddit, LinkedIn) with a clear extension path for new providers, without modifying core ingestion logic.

## Decision
Implement a `ISocialProvider` interface with a `ProviderRegistry` for runtime lookup. Each provider is independently injectable and fully isolated.

## Structure

```
ISocialProvider (interface)
 ├── TwitterProvider
 ├── RedditProvider
 └── LinkedInProvider

ProviderRegistry
 └── get(provider: SocialProvider): ISocialProvider
```

## Adding a New Provider
1. Create `src/providers/<name>/<name>.provider.ts` implementing `ISocialProvider`
2. Register it in `ProviderRegistry` constructor
3. Add the provider value to the `SocialProvider` enum
4. Add migration for enum value
5. Add env vars for OAuth credentials

No changes needed to `IngestionProcessor`, `SocialService`, or `SchedulerService`.

## Consequence
The core ingestion pipeline is completely provider-agnostic. Provider failures are isolated — one failing provider does not affect others.
