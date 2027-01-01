# Roadmap

**Current Status**: Phase 0 → Phase 1 planning complete; awaiting owner approval

---

## Phase Gates

**Progress (2027-01-01):** EQdkp Plus history import, public raid, loot, event
and character history pages, raid dump uploads, raid deletion, manual loot entry
and admin approvals are done. Next: loot detection from log files and manual
adjustments, so the old site can be retired.

Each phase has entry criteria (deliverables from previous phase) and exit criteria (working features).

| Phase | Name | Status | Entry | Exit | Effort |
|---|---|---|---|---|---|
| **Phase 0** | Specification | [x] Complete | Project decision | Starter docs, schema draft, GUILD_RULES questionnaire | — |
| **Phase 1** | Foundation | [ ] Ready to start | Owner approval, dev assigned | Fresh clone → `npm ci` → `npm run dev` works; CI passing | 1–2 weeks |
| **Phase 2** | Identity & Guild | [ ] Planned | Phase 1 complete | OAuth2 login, memberships, roles, admin bootstrap tested | 1–2 weeks |
| **Phase 3** | DKP | [ ] Planned | Phase 2 + GUILD_RULES.md finalized | Ledger, balance, awards, reversals, concurrent tests passing | 2–3 weeks |
| **Phase 4** | Raids | [ ] Planned | Phase 3 + import samples | Raids, attendance, imports, deduplication, correction workflow | 1–2 weeks |
| **Phase 5** | Loot | [ ] Planned | Phase 4 | Manual awards, reversals, item search, CSV export | 1 week |
| **Phase 6** | EQ Integration | [ ] Future | Phase 5 | Log parser, item catalog, Discord bot, wishlists (optional) | 1–2 weeks |
| **Phase 7** | Production | [ ] Future | Phase 6 + security review | CentOS/nginx deployment, backups, monitoring, TLS | 1–2 weeks |
| **Phase 8+** | Auctions | [ ] Deferred | Phase 7 + feature design | Live bidding, real-time, auction tables (separate enhancement) | — |

---

## Phase 1: Foundation (In Detail)

**Goal**: Establish project scaffolding, validated database, local development environment and CI/CD.

**Entry Criteria**:
- [x] Specification complete (AGENTS.md, README.md, REQUIREMENTS.md, ARCHITECTURE.md, ROADMAP.md)
- [x] Data model proposed (database/prisma/schema.prisma)
- [x] Owner approval of PHASE1_PLAN.md and timeline
- [ ] Developer assigned (40–60 hours available)

**Deliverables**:

| Deliverable | Acceptance Criteria |
|---|---|
| **Monorepo structure** | npm workspaces; frontend, backend, shared packages; strict TypeScript; no semantic versioning |
| **Backend (Express)** | TypeScript, module structure (auth, guilds, roster, etc.), health check endpoint, dev/build scripts, linting passing |
| **Frontend (React/Vite)** | Tailwind, shadcn/ui, router, placeholder pages (login, dashboard), dev/build scripts, linting passing |
| **Database** | Schema validated against Prisma 7 + MariaDB; migration created and tested; migration destroy+recreate works |
| **Environment config** | .env.example, docs/SECRET.md, .gitignore correct; no secrets in Git |
| **Linting/Formatting** | ESLint, Prettier; `npm run lint` and `npm run format:check` pass |
| **Type checking** | TypeScript strict mode; `npm run type-check` passes; no `any` types |
| **Testing** | Vitest setup; 5+ example tests (unit + integration); test database lifecycle working |
| **CI/CD** | GitHub Actions workflow; lint, typecheck, test, build on PR |
| **Documentation** | PHASE1_PLAN.md progress, DECISIONS.md updated, .github/CONTRIBUTING.md drafted |
| **Local dev** | Fresh clone → `npm ci` → `npm run dev` → all services running in <2 minutes |

**Exit Criteria** (All must pass):

- [x] Fresh clone installs without errors (`npm ci` succeeds)
- [x] Database migrations apply successfully (from empty → current schema)
- [x] Backend and frontend dev servers start and respond to basic requests
- [x] `npm run lint`, `npm run type-check`, `npm run test` all pass
- [x] `npm run build -ws` produces artifacts in backend/dist and frontend/dist
- [x] GitHub Actions CI workflow runs on PR and all checks pass
- [x] Documentation current (PHASE1_PLAN.md, DECISIONS.md, CONTRIBUTING.md)
- [x] No real guild data, secrets, or build artifacts in Git

**Key Decision Points**:
1. Node.js LTS version (20.x, 22.x?)
2. Prisma version (7, or pinned to specific?)
3. Package manager (npm, Yarn, pnpm?)
4. Frontend router (react-router-dom, TanStack Router?)
5. Testing framework (Vitest + Jest, or Jest only?)

**Blockers & Mitigations**:
- Monorepo tool complexity → Validate TypeScript path resolution early
- Database migration rollout → Test destroy + recreate from scratch
- Composite foreign keys → Review generated SQL, verify FK constraints
- Dependencies conflict → Use exact versions, test `npm ci` from scratch

**Next Session Handoff**:
- Running backend and frontend dev servers
- Validated database migrations
- Example integration tests demonstrating guild-scoped queries
- CI/CD passing all checks
- Ready to implement Phase 2 (OAuth2, identity)

---

## Phase 2: Identity & Guild (Outline)

**Goal**: Enable Discord sign-in, role-based access control, membership management.

**Testing increment**: Discord OAuth uses a configured callback and same-origin
proxy for local/PM2 preview testing. Sessions and profiles remain in memory;
guild authorization, persistent sessions, HTTPS deployment and live Discord
verification remain open. This does not complete Phase 2.

**Blockers**: Phase 1 complete; Discord OAuth app credentials available; admin bootstrap procedure decided.

**Key Features**:
- Discord OAuth2 authorization flow (minimum scopes; server-managed sessions)
- Session management (opaque tokens, HttpOnly cookies, rotation)
- Guild and membership models (roles, permissions)
- Admin bootstrap (initial user assignment)
- Role-based authorization checks on all requests

**Exit Criteria**:
- Unauthorized requests rejected; cross-guild requests rejected
- Main/alt history preserved through membership changes
- Integration tests verify guild isolation
- Audit trail records role changes

---

## Phase 3: DKP (Outline)

**Goal**: Implement append-only ledger, balance calculations, concurrent award safety.

**Testing increment**: The site shows public standings and character pages from
an imported EQdkp Plus snapshot (`npm run import:standings`). It does not import
ledger entries or provide synchronized standings; opening-balance ledger entries
and persisted character links remain open.

**Blockers**: Phase 2 complete; GUILD_RULES.md finalized (account ownership, precision, awards, decay, corrections, etc.).

**Key Features**:
- Immutable ledger entries (no edits; reversals are compensating entries)
- Fixed-point DECIMAL(18,4) math (no floating-point)
- Transaction locks for account-level concurrency
- Idempotency keys for safe retries
- Reversals with audit trail
- Standings and balance reports (read-only from ledger)

**Exit Criteria**:
- Balance reconciles exactly to ledger sum
- Concurrent debits tested; no double-awards
- Reversals preserve original entries; can reverse a reversal once
- Negative balance policy enforced
- Audit trail shows all changes

---

## Phase 4: Raids (Outline)

**Goal**: Manage raids, attendance ticks, import workflows, deduplication.

**Blockers**: Phase 3 complete; import format samples collected from EiE; attendance formula decided.

**Key Features**:
- Raid creation and tick management
- EverQuest raidlist import and parsing
- Attendance recording (one per account/tick)
- Duplicate detection (content hash, skip repeat imports)
- Correction workflow (member requests → officer approval)
- Attendance reports (30/60/90/180/365-day windows)

**Exit Criteria**:
- Known fixtures accepted without modification
- Duplicates harmless; preview before commit
- Ambiguous entries require manual review
- Totals match expected attendance
- Corrections preserve original facts

---

## Phase 5: Loot (Outline)

**Goal**: Manual loot awards, reversals, item management, CSV export.

**Blockers**: Phase 4 complete; manual loot cost approval process decided.

**Key Features**:
- Officer selects raid, item, recipient, cost
- Atomic ledger entry (award + debit)
- Item search and history
- Loot reversals (preserve original; create compensating entries)
- CSV export (member-visible or restricted?)

**Exit Criteria**:
- Loot and ledger entries commit atomically
- Reversals create audit trail
- Concurrent purchases tested
- Exports sanitized (no injection)

---

## Phase 6: EverQuest Integration (Outline)

**Goal**: Automated item catalog, log parsing, Discord notifications, wishlists.

**Blockers**: Phase 5 complete; feature design and integration scope decided.

**Key Features** (Optional; prioritize by guild need):
- EQ item catalog lookup (or manual mapping)
- Raid log parser (progression tracking, optional)
- Discord notification bot (loot/balance updates)
- Member wishlists (never grants auction privileges)

**Exit Criteria**:
- Integrations scoped and tested
- No game account linking or in-game commands
- Data provenance clear and audited
- Privacy respected (opt-in notifications)

---

## Phase 7: Production Readiness (Outline)

**Goal**: Deploy to CentOS/nginx, monitoring, backups, security review.

**Blockers**: Phase 6 complete; security review passed; owner infrastructure access; production TLS certificate ready.

**Key Features**:
- CentOS Stream 10 deployment guide
- nginx reverse proxy configuration (TLS, proxying)
- SELinux policies (if applicable)
- Database backup and restore procedures
- Monitoring and alerting (health checks, error logs)
- Upgrade and rollback runbook
- Secrets management (environment, rotation, audit)

**Exit Criteria**:
- Application deployed and responding to production requests
- Backups created and tested (restore to empty host works)
- Monitoring active (logs, errors, uptime)
- Security checklist passed
- Owner approval for live guild use

---

## Phase 8+: Future Enhancements

**Goal**: Auctions, real-time bidding, additional features (if approved).

**Status**: Explicitly deferred. Not in initial release. Can be evaluated separately after Phase 7 success.

**Candidates**:
- Live bidding and auction tables (requires websockets, separate design)
- Automatic item pricing based on historical data
- Multi-guild onboarding and self-service administration
- Advanced reporting and analytics
- Mobile app
- In-game chat bridge (no automation; read-only)

**Decision Process**: Collect guild feedback post-launch; evaluate each feature independently; prototype if complexity warrants.

---

## Decision Dependencies

| Phase | Blocked By | Decision Required | Notes |
|---|---|---|---|
| **Phase 1** | None | Node LTS, Prisma, MariaDB versions | No application logic; just infrastructure |
| **Phase 2** | Phase 1 | Admin bootstrap procedure, Discord app credentials | Requires owner infrastructure |
| **Phase 3** | Phase 2 + GUILD_RULES | Account ownership, precision, awards, decay, corrections | Core DKP rules; non-negotiable |
| **Phase 4** | Phase 3 + imports | Import format spec, attendance formula, eligible criteria | Needs real EQ samples |
| **Phase 5** | Phase 4 | Loot cost approval, zero-cost policy, reversal limits | Workflow depends on officer roles |
| **Phase 6** | Phase 5 | Integration scope (log parser? item catalog? bot? wishlists?) | Optional; depends on guild need |
| **Phase 7** | Phase 6 + security | Infrastructure, backup strategy, monitoring, TLS | Deployment authority required |
| **Phase 8+** | Phase 7 | Auction design, real-time scope | Separate evaluation; not guaranteed |

---

## Progress Tracking Template

Add this to each phase checklist as work progresses:

```markdown
### Phase N: [Name]

**Start Date**: YYYY-MM-DD  
**Expected End**: YYYY-MM-DD  
**Actual End**: YYYY-MM-DD  

#### Completed Deliverables

- [x] Task 1
- [x] Task 2
- [ ] Task 3 (blocked by X; needs Y)

#### Issues & Mitigations

| Issue | Impact | Resolution |
|---|---|---|
| Composite FK generation failed | Database migrations blocked | Prisma version X needed; using Y |

#### Decision Updates

- **D010**: Decided on npm (not Yarn) for consistency
- **D015**: Import format TBD; collecting samples from officers

#### Next Steps

- Provide Phase N+1 handoff
- Tag commit as v0.N.0
```

---

## Success Metrics (Full Release)

By end of Phase 7, EternalDKP should:

✅ **Functional**: Guild can import raids, track attendance, award loot, view standings  
✅ **Secure**: Authorization enforced; audit trail immutable; backups tested  
✅ **Reliable**: No DKP rounding errors; concurrent awards safe; migrations reversible  
✅ **Discoverable**: Documentation complete; troubleshooting guide available; contributions welcomed  
✅ **Maintainable**: Code typed and tested; linted and formatted; decision log current  

---

## Updated by

- **D001–D015**: Analysis & planning (2024-12-25)
- Next update: Phase 1 completion

---

## Questions?

Refer to:
- **PHASE1_PLAN.md**: Detailed Phase 1 implementation breakdown
- **PHASE1_SUMMARY.md**: Executive summary for owner approval
- **ARCHITECTURE_REVIEW.md**: Architectural soundness, risks, recommendations
- **docs/GUILD_RULES.md**: Guild rule decisions needed
- **docs/SECURITY.md**: Security checklist for each phase
- **AGENTS.md**: Coding standards and discipline
