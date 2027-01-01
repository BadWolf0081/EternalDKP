# Decision log

| ID | Status | Date | Decision | Rationale | References |
|---|---|---|---|---|---|
| D001 | Confirmed | Starter | Original self-hosted EverQuest Live DKP site; first guild EiE on Povar. | Community-driven, cost-free, self-hosted control. | README.md |
| D002 | Confirmed | Starter | React/TypeScript/Vite/Tailwind/shadcn, Node/Express/Prisma/MariaDB, Discord OAuth2 and Docker Compose. | Proven stack; active community; type safety; self-hosted DB; no paid APIs. | ARCHITECTURE.md |
| D003 | Confirmed | Starter | No live bidding, auctions or Socket.IO in initial release. Manual loot only. | Scope reduction; auctions are separate enhancement. | AGENTS.md, ROADMAP.md |
| D004 | Confirmed | Starter | Append-only ledger, configurable rules, raid imports, audit and security. | Immutable financial records; audit trail; guild customization. | docs/DATA_MODEL.md |
| D005 | Proposed | Phase 1 | Modular monolith with npm workspaces; Express, React, shared TypeScript configs. | Single lockfile; type sharing; avoids premature microservices. | PHASE1_PLAN.md |
| D006 | Proposed | Phase 1 | Fixed-point DECIMAL(18,4), ledger-derived balance, transaction locks and one award per account/tick. | Precision for DKP math; immutable balance; concurrency safety. | docs/DATA_MODEL.md |
| D007 | Open | Phase 3 | Guild rule specifics (account ownership, precision, awards, attendance, decay, corrections). | Blocks ledger/raid implementation; requires officer input. | docs/GUILD_RULES.md |
| D008 | Pending | Phase 1 | Node LTS version (20.x, 22.x, or other); Prisma version; exact MariaDB compatibility. | Version alignment; long-term support; dependency stability. | PHASE1_PLAN.md |
| D009 | Confirmed | Starter | Do not create external repository, push to GitHub or deploy during starter preparation. | Security; owner retains control of public code release. | AGENTS.md |
| D010 | Proposed | Phase 1 | Monorepo layout: packages/{backend, frontend, shared}; root tsconfig.json with strict mode. | Shared configurations; type safety; modularity. | PHASE1_PLAN.md |
| D011 | Proposed | Phase 1 | ESLint + Prettier for linting/formatting; Vitest + Jest for unit/integration tests. | Consistency; type-aware linting; fast tests; real database integration. | PHASE1_PLAN.md |
| D012 | Proposed | Phase 1 | GitHub Actions CI/CD: lint, typecheck, test, build on PR; Docker required for test MariaDB. | Automated quality gates; PR safety; reproducible builds. | PHASE1_PLAN.md |
| D013 | Proposed | Phase 2 | Discord OAuth2: `identify` scope only; server-managed sessions; HttpOnly cookies; rotation after login. | Minimum permissions; session security; CSRF protection. | docs/SECURITY.md |
| D014 | Proposed | Phase 1 | .env variables for secrets; .env.example with placeholders; docs/SECRET.md checklist. | No secrets in Git; clear setup for contributors; dev/prod consistency. | PHASE1_PLAN.md |
| D015 | Open | Phase 4 | EverQuest import formats: exact specification for raidlist, guild roster, variant handling. | Blocks import parser; requires officer samples. | docs/IMPORTS.md |
| D016 | Superseded | 2026-12-25 | Browser-only EQdkp Plus snapshot preview. | Replaced at the owner's request by a protected shared snapshot. | docs/IMPORTS.md |
| D017 | Superseded | 2026-12-25 | Temporary single-guild snapshot access requires an explicit viewer allowlist and current Discord server membership. | Replaced by D018. | docs/IMPORTS.md |
| D018 | Confirmed | 2027-01-01 | Current standings are public without login. Characters and their DKP exist without a registered user. | Owner request: ease of access, and members can see DKP before registering. | docs/IMPORTS.md |
| D019 | Confirmed | 2027-01-01 | Mains and alts share one DKP pool. Changing which character is the main for DKP awarding requires approval from a holder of the configured Discord admin role. Admins may currently approve their own requests. | Owner rule. | docs/GUILD_RULES.md |
| D020 | Confirmed | 2027-01-01 | The database schema is versioned: numbered SQL files are applied at backend startup and recorded in `SchemaVersion`. | Owner request; schema changes must not require re-imports. | docs/IMPORTS.md |
| D021 | Confirmed | 2027-01-01 | Import the full EQdkp Plus history (raids, attendance, loot, adjustments) and derive DKP and attendance from it; aim to match EQdkp Plus features. History pages require login (see D028). | Owner request. | docs/IMPORTS.md |
| D022 | Confirmed | 2027-01-01 | Admins post raids by uploading a raid dump. A pool earns a raid's DKP once, paid to its main, including when only an alt attended. | Owner rule; alts never receive DKP themselves. | docs/IMPORTS.md |
| D023 | Confirmed | 2027-01-01 | An unknown name in a dump is added with 0 DKP and needs admin approval before it receives DKP. Adding an alt that has its own history also needs admin approval. | Owner rule; prevents new alts earning DKP. | docs/IMPORTS.md |
| D024 | Confirmed | 2027-01-01 | Admins may delete a raid, which removes its attendance and DKP, unless it has loot or adjustments. A copy of the deleted raid is kept. | Owner rule. | docs/IMPORTS.md |
| D025 | Confirmed | 2027-01-01 | Item names preview stats looked up on Allakhazam by exact name, cached in MariaDB, shown as text with a source link. Item icons are also fetched from Allakhazam and stored in MariaDB. Misses are retried after 7 days. | The EQdkp export holds no item stats or images. Allakhazam's terms of use have not been reviewed. | backend/src/services/items.ts |
| D026 | Confirmed | 2027-01-01 | Admins add loot on a raid at a base price with an optional 35% or 65% discount, neither selected by default. The discounted amount is charged to the named character's pool. Removing an entry returns the DKP and keeps a copy. No balance check is applied. | Owner rule. Whether spending may exceed a balance is undecided. | backend/src/services/loot.ts |
| D027 | Confirmed | 2027-01-01 | Admins set the guild name, server name and header banner on the site; they are stored in the database. | Owner request. | backend/src/services/site.ts |
| D028 | Confirmed | 2027-01-01 | Visitors who are not signed in see only active members' names and current DKP; everything else, including character history and inactive members, requires Discord login. Replaces the public history pages. | Owner rule. | backend/src/routes/standings.ts, backend/src/routes/history.ts |
| D029 | Confirmed | 2027-01-01 | Admins add or remove DKP for selected members, by a fixed amount each or a percentage of current DKP, with a required reason. Percentages skip zero and negative balances and round to 0.01. Corrections are further adjustments. | Owner request; the percentage handling is an implementation choice open to change. | backend/src/services/adjustments.ts |
| D030 | Confirmed | 2027-01-01 | Optional inactivity decay, off by default: after a set number of days without a raid (default 90), a pool loses a set amount (default 20) once per interval (default 7 days), as adjustment entries. It never goes below zero, does not back-charge missed intervals and skips members who have never raided. | Owner request; the limits on charging are implementation choices open to change. | backend/src/services/decay.ts |
| D031 | Confirmed | 2027-01-01 | The admin maps the Officer and Junior Officer guild ranks to Discord roles and chooses what each may manage. Members, raid members and alts need no role. Claiming an officer or junior officer character (any character in such a pool) waits for admin verification. | Owner request. Implementation choices open to change: only the admin role verifies officer claims or edits permissions, admins' own claims skip the wait, and the site never assigns Discord roles. | backend/src/services/access.ts |
| D032 | Confirmed | 2027-01-01 | Members upload `/outputfile inventory` files for their own characters; worn items and augments are shown in the in-game slot layout. Bags and bank are not sent or stored. | Owner request. Implementation choices open to change: only the linked member uploads, and any logged-in member can view. | backend/src/services/gear.ts |

**How to Add Decisions**:
1. Assign ID: continue from last (e.g., D016)
2. Status: Proposed, Pending (approval), Confirmed, Open (blocked), Deferred (later phase)
3. Date: phase name or calendar date (e.g., "Phase 1", "2024-12-25")
4. Decision: concise statement (1–2 sentences)
5. Rationale: why chosen; what problem it solves
6. References: documents/links that justify the decision
7. Update ROADMAP.md, affected docs and this table when status changes
