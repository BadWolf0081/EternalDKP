# Architecture proposal

## Stack and deployment
The listed technologies are confirmed for the starter; exact versions and implementation details are proposed pending compatibility checks.

| Layer | Choice |
|---|---|
| UI | React, TypeScript, Vite |
| Styling | Tailwind CSS, shadcn/ui (locally owned accessible components) |
| API | Node.js, Express, TypeScript |
| Persistence | Prisma ORM, MariaDB (Prisma mysql connector) |
| Authentication | Discord OAuth2 authorization-code flow; server-managed sessions |
| Transport | HTTPS + JSON REST; no websockets |
| Packaging | Docker Compose; separate app and database containers |
| Production | CentOS Stream 10, nginx reverse proxy, TLS |
| Testing | Proposed Vitest, API integration tests against real MariaDB, Playwright |
| CI | Proposed GitHub Actions (lint, typecheck, tests, build, migration validation) |

Start with a modular monolith; avoid microservices, Redis and message queues until demonstrated necessary. Prefer npm workspaces and a single lockfile, pending Phase 1 approval. Use an active supported Node LTS and MariaDB line; pin resolved versions after verifying compatibility.

```mermaid
flowchart TD
  B[Browser / React] --> N[nginx HTTPS]
  N --> A[Express API]
  N --> F[Static frontend]
  A --> D[(MariaDB via Prisma)]
  A --> O[Discord OAuth2]
  A --> I[Import validation and parser]
  I --> D
```

Same-origin web and API in production; in development use Vite proxy. Use a separate unprivileged DB application account and migration account. No public DB port in production. OAuth requires Discord access only for sign-in, not paid APIs.

## Backend boundaries
- auth: OAuth state, session handling, access checks, roles
- guilds/characters: roster, membership and historical DKP-account assignment
- rules: validated immutable policy versions
- ledger: sole writer of points, entries, reversals and reconciliation
- raids: sessions, ticks, attendance, correction workflows
- loot: manual awards and reversals orchestrating ledger service
- imports: format detection, parse, preview, dedupe, commit
- audit: immutable actor/action trail
- reports: read-only standings, attendance, exports

HTTP controllers validate and authorize requests then delegate to services. Services own transactions. Repositories scope all queries by guild. Do not allow controllers to post raw point rows or modify posted ledger entries.

## Data and concurrency
See docs/DATA_MODEL.md and database/prisma/schema.prisma. Use exact DECIMAL values, unique scoped idempotency keys, stable IDs, unique attendance per tick/account as approved, applied ruleset versions, and transactions for related changes. Serialize balance-affecting writes for each account under database locking or a tested equivalent; retry transactions safely. Multi-account operations lock accounts in deterministic order.

Reports calculate from ledger, not a mutable balance field. If scale eventually requires cached totals, rebuild and reconcile from authoritative entries. Keep timestamps UTC; display using chosen guild timezone.

## Authentication
Discord sign-in identifies an application user via stable Discord user ID, not display name. Local guild membership and roles are authoritative; do not assume Discord server membership grants access. Explicit admin bootstrap procedure required. Use server-side sessions with opaque cookies, revoke sessions on logout, CSRF protections for mutations, state validation for OAuth, and minimal OAuth scopes. Do not persist Discord access/refresh tokens unless a separately approved integration needs them.

## Frontend pages
Login, guild selector (when applicable), dashboard, standings, character detail, raid list/detail, attendance, loot history, import preview, officer ledger actions, audit, guild rules and user access. Provide status/error/empty states and confirmation for consequential actions. Build reusable tables, filters, forms and accessible dialogs. Create a distinct design.

## Configuration
Environment secrets outside Git. Public frontend build variables must contain no secrets. Configure exact public origin/callback; enforce HTTPS in production. The included Compose configuration is local database-only; application containers, migrations, TLS and backup jobs are Phase 1 or later deliverables.

## Testing strategy
Unit: fixed-point policy, parser formats, attendance formula.
Integration: real MariaDB migrations, concurrent debits, atomic failures, duplicate retries, guild isolation, role changes and export authorization.
End-to-end: login boundary (mock provider for tests), raid import, manual loot, standings, correction and reversal.
Operations: database restore, rollback plan, health/readiness endpoints and upgrade runbook.
