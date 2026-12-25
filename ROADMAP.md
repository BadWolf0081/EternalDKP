# Roadmap

Status legend: [x] specification checkpoint reached; [ ] implementation not started. The project-owner approves rule decisions and release gates.

- [x] Phase 0 — Starter specification, no deployment or external repository.
- [ ] Phase 1 — Foundation: verify versions; choose package manager and layout; initialize React/Vite/Tailwind/shadcn, Express, TypeScript and Prisma; create validated migrations; wire local Compose and scripts; CI and smoke tests. Exit: fresh clone installs, starts locally and tests pass; no real data required.
- [ ] Phase 2 — Identity & guild: Discord OAuth2, sessions, role policy, admin bootstrap and roster/character/account membership. Exit: unauthorized and cross-guild requests rejected; main/alt history preserved.
- [ ] Phase 3 — DKP: agree rules from docs/GUILD_RULES.md, implement exact ledger, scoped idempotency, transaction locks, reversals, audit and standings. Exit: reconciled totals, negative-balance policy and concurrency/immutability tests pass.
- [ ] Phase 4 — Raids: validated raid dump and roster import, preview, mapping, attendance ticks, correction workflow and reports. Exit: known fixtures accepted, duplicates harmless, ambiguous entries require review, totals reproduce expected attendance.
- [ ] Phase 5 — Loot: manual officer purchases, item entry/search, history, reversals and CSV exports. Exit: records and point deductions commit atomically; retries and concurrent purchases tested.
- [ ] Phase 6 — EverQuest integration: optional log parser, item catalog research, Discord notification bot, approved wishlists. Exit: scoped integrations, validated data provenance and privacy, no gameplay automation.
- [ ] Phase 7 — Production readiness: security review, tests, monitoring, migrations, tested backups/restores, nginx/SELinux runbook and owner-approved deployment. Exit: deployment authorized separately.
- [ ] Phase 8 — Future enhancements: evaluate live bidding/auctions independently; decide if real-time transport is needed. Do not implement any of this during initial release.

## Next session
Use docs/CODEX_START.md. Review the proposed schema and unresolved decisions, then plan Phase 1. No application code or dependencies are included in this starter. Update this document as work is completed; record commands/test results and decision references.
