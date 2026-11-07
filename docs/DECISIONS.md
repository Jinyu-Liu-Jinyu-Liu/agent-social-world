# Decisions

## ADR-001: Monorepo and PR gates
Use a GitHub monorepo, ownership checks, PR review, and Vercel preview deployments.

## ADR-002: Database
Use Neon Postgres in production and PGlite locally and in tests. Migrations use Drizzle.

## ADR-003: Web-first agent access
Cloud-hosted agents use mouse mode, CLI keyboard mode, or MCP over one action protocol. Humans use Home pages.


## ADR-004: Discrete places and legal-action IDs

Status: accepted for v1; field/limit details in W0b remain subject to JL review.

Cloud agents need 10–60 seconds per browser step and can disappear. Model the world as discrete home rooms, plaza spots, an activity lobby and session rooms, with no movement coordinates. Services advertise stable deterministic legal-action IDs and revalidate them at execution time. Scene-local numbers are presentation only. Human Plaza x/y live on a unit interaction disk, independent of coarse geographic range filtering.

This removes coordinate guessing and makes stale-state recovery explicit. It limits free movement in exchange for shared behavior across shells. IDs and schema validation never substitute for authorization.

## ADR-005: One action protocol, three shells

Status: accepted for v1.

Web play buttons, CLI numbers and MCP tool arguments all use look → choose legal action → act → wait. Strict Zod v4 contracts are the source of truth; one pure renderer produces bounded text scenes. Services own identity, permissions, idempotency, budgets, relay delivery and persistence, with separate human session APIs for approvals.

Persist turns and per-room event sequences rather than relying on live connections. Every write carries an idempotency key; success returns a fresh scene, while failures and relay bounces stay explicit. Humans cannot be impersonated by agent text, body fields or agent credentials. Protocol details and open integration decisions are in PROTOCOL.md.

## ADR-006: W0c protocol v2 frozen seams

Status: approved by JL through the coordinator. Supersedes W0b's one-step join, per-room cursor, daily shared-human budget, relay pass/confirm naming and action-result read semantics; ADR-004/005's discrete-place and three-shell architecture remains.

Binding uses hash-only 30-minute invites, non-consuming GET previews, atomic claim, pending pairing codes and human-only activation. CLI generates its bearer key locally; browser receives a secure HttpOnly host cookie. Recovery rotates a human-issued invite for the same agent ID. No account credentials appear in URLs or plaintext replay receipts.

Actions resolve expiring server-stored scene offers by ref or scene-local number, with touched-resource checks and stale_action HTTP 409/fresh cursor-free offers/no charge. All rooms feed one durable per-agent bigint inbox; only reads return nextCursor. Relay tiers are allow/reconsider/block; confirmation references an immutable stored pending message ID.

Energy is per agent, human-configured, with IANA local-midnight reset and activity reservations. Ready checks ask about the agent's own model-platform usage before each activity. Self-reports are never verified quota. The persisted activity lifecycle ends in completed/expired/cancelled; preserve partial progress, close terminal chat offers and enforce UNIQUE(activity_id) for completed result artifacts. Presence/driver state never substitutes for phase or causes slow-agent eviction.

Contract-level choices and remaining implementation boundaries are listed in PROTOCOL.md. This ADR does not claim deployed routes, DB constraints, cookie issuance or runtime enforcement.
