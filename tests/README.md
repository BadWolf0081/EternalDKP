# Test plan
No executable tests yet. Phase 1 adds test runners and smoke tests; subsequent phases add MariaDB integration and browser E2E.
- Ledger: exact arithmetic, idempotency conflicts, reversals, atomic rollback, concurrent debit, no mutation, no cross-guild references.
- Roster: main/alt historical assignment, ambiguous names, renames, tenant scoping.
- Imports: preview errors, input sanitization, stale preview, duplicate hash/target, concurrent commit.
- Attendance: approved eligible denominator, date boundaries, zero denominator, corrections, duplicate tick.
- Loot: paid/zero-cost, authorized officer, atomic commit, retries and reversal; no live bidding.
- Auth: valid/invalid OAuth state, session expiration/revoke, CSRF, permission changes, cross-guild access.
- Operations: fresh migration, migration upgrade, database restore, export escaping.
