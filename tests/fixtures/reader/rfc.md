# RFC: Move sessions from Redis to Postgres

Status: Proposed
Author: Ana Ruiz

## Problem
Redis holds nothing but sessions now. It costs $310 a month and paged us twice in November.

## Proposal
Store sessions in Postgres with a 30-day expiry. Reads go through the existing connection pool.

## Alternatives considered
- Keep Redis. Rejected: one more thing to run.
- Signed cookies. Rejected: we can't log someone out early.

## Risks
- Login gets slower. We measured 4 ms with Redis and 7 ms with Postgres.
- The first cleanup job could lock the table.

## Open questions
- Do we keep people signed in during the switch?

## Rollout
1. Write to both for one week.
2. Read from Postgres.
3. Turn Redis off on 2 March 2027.
