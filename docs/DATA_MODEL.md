# Proposed database model

See database/prisma/schema.prisma. This is a reviewable Prisma draft, not a validated migration. It uses MariaDB-compatible types, scoped composite foreign keys and a normalized model. Validate with the selected Prisma CLI and integration tests against MariaDB, review generated SQL, and adjust before applying a migration.

## Main relationships

```mermaid
erDiagram
  USER ||--o{ MEMBERSHIP : joins
  GUILD ||--o{ MEMBERSHIP : contains
  GUILD ||--o{ DKP_ACCOUNT : owns
  MEMBERSHIP o|--o{ DKP_ACCOUNT : controls
  CHARACTER ||--o{ CHARACTER_ASSIGNMENT : has
  DKP_ACCOUNT ||--o{ CHARACTER_ASSIGNMENT : shares
  GUILD ||--o{ RULE_VERSION : configures
  GUILD ||--o{ RAID : hosts
  RAID ||--o{ RAID_TICK : contains
  RAID_TICK ||--o{ ATTENDANCE : records
  DKP_ACCOUNT ||--o{ ATTENDANCE : earns
  RAID ||--o{ LOOT_AWARD : contains
  ITEM ||--o{ LOOT_AWARD : describes
  DKP_ACCOUNT ||--o{ LEDGER_ENTRY : posts
  RULE_VERSION ||--o{ LEDGER_ENTRY : governs
  LOOT_AWARD o|--o{ LEDGER_ENTRY : explains
  ATTENDANCE o|--o{ LEDGER_ENTRY : explains
  GUILD ||--o{ AUDIT_EVENT : records
```

- Users are global Discord identities; memberships are guild-scoped. A membership can own zero or more accounts pending guild rules. Imported characters can exist before a Discord account is linked.
- Characters use stable internal IDs, normalized lookup names and dated alias/assignment histories. Main/alt assignments share accounts as agreed. Historical points remain on their original accounts.
- Rules are immutable versions. Raid ticks store applied rules and points rather than recomputing historical attendance against the latest policy.
- An attendance row records credited presence for an account at a tick. Proposed unique account/tick prevents double-awarding mains and alts. Retain original names and source information as needed. A different account eligibility formula or recording every present alt may require an additional observation/eligibility table.
- Loot records store item and recipient snapshots, actual cost and account. No bids or auction records.
- Ledger entries have signed fixed-point amounts and explicit source references, rule version, actor, reason and dates. Audit records describe events; the ledger is the authority for balances.
- Import metadata includes a content hash, target context, parser version and result counts, not raw logs.

## Required integrity rules (not all expressible in Prisma)
Use database constraints, restricted database grants, migration SQL and service-level transactions; document which layer enforces each invariant and integration-test it.
1. Same-guild referential integrity (composite guild/id keys); authorization on every request, including indirect IDs.
2. Ledger and audit are append-only. Application database role should have SELECT/INSERT only for those tables; migrations use separate credentials. Add defensible checks/triggers as needed. Deactivation not cascading deletion.
3. Amount nonzero, exactly representable, signed correctly by kind; cost nonnegative. A zero-cost loot award or zero-point tick creates factual history and audit, not a zero ledger row. Validate bounds and currency precision.
4. One original attendance credit per attendance row; one original debit per paid loot award, enforced using deterministic idempotency and source-linked database uniqueness design (e.g. extra source-key constraint during migration review). Reversals use distinct IDs.
5. A full reversal must refer to an original posted entry, same guild and account, exact opposite amount, only once; no reversal chains until a policy explicitly permits them. Corrections to amounts are reverse-and-repost. Never delete the original. Loot reversal and its ledger compensation (if paid) commit atomically.
6. No overlapping character/account assignment periods for a character; at most one current main per account if approved. Update under lock. A roster import must never automatically merge identities without review.
7. Use a historical eligibility snapshot or equivalent approved model for attendance denominators. The current schema intentionally does not finalize eligibility, per-character observation, correction invalidation events or rule settings format. Resolve these before Phase 4, preserving original facts with append-only correction events.
8. Finalize actor linkage for loot reversals, business idempotency payload fingerprint and pending correction uniqueness during schema review. Same idempotency key with different request data must return conflict, not silently succeed.
9. For all balance-affecting operations lock the relevant account(s), check policy, create domain record and ledger entry(s), append audit, then commit. Do not rely on a pretransaction balance read.
10. Rules and historical events retain immutable snapshots. Use UTC stored timestamps, explicit effective and posting times; decide backdating and timezone windows.

## Example (synthetic, not EiE rules)
An account receives 10.0000 points for a tick; officer records item cost 4.5000. Ledger amounts are +10.0000 and -4.5000, giving 5.5000. Reversal adds +4.5000, balance 10.0000, while original purchase remains visible as reversed. No balance field changes. Use decimal library/Prisma Decimal, never JS Number for arithmetic.

## Proposed reports
Current DKP = sum of committed signed amounts. Category totals must specify how refunds and adjustments appear. Attendance rate = approved attendance numerator / eligible denominator; show N/A if no eligible events, not a misleading 0%. Define 30/60/90/180/365-day windows and timezone precisely, test boundary timestamps.

## Migration practice
Generate initial migration only after schema/policy review; inspect indexes, FK semantics, decimal/check constraints and collation choices. Test migration from empty database, from prior schema and restore a backup in development. Use separate migrator credentials; application must not run migrations implicitly in production.
