# ADR-001: Queue Technology — BullMQ over AWS SQS

## Status
Accepted

## Context
The ingestion pipeline requires asynchronous job processing with retries, backoff, idempotency, dead-letter handling, and per-provider concurrency limits.

## Decision
Use **BullMQ + Redis** rather than AWS SQS.

## Rationale

| Criteria | BullMQ | SQS |
|---|---|---|
| Local dev | Works out of the box | Requires LocalStack or mocking |
| Job visibility | Built-in dashboard (Bull Board) | CloudWatch only |
| Rate-limit support | Per-queue rate limiters built in | External coordination needed |
| Delay/backoff | Configurable per-job | Fixed visibility timeout |
| Deduplication | Job ID dedup natively | Content-based hash required |
| Cost | Redis cost (already present) | Per-message fees |

## Trade-offs
SQS would be preferred at very large scale (>10K msg/sec) for its managed durability guarantees. BullMQ relies on Redis AOF for persistence.

## Consequence
Redis becomes a critical-path dependency. We mitigate this with AOF persistence, healthchecks, and retry logic that handles transient Redis failures gracefully.
