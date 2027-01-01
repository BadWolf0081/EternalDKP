# Guild policy questionnaire — EiE / Povar

Rows are unresolved unless marked **Decided**. Officers/project owner must provide decisions before behavior is implemented. Synthetic values are allowed only in clearly marked tests.

| Decision | Questions |
|---|---|
| Account ownership | **Decided (D019):** mains and alts share one pool; changing the main for DKP awarding needs admin approval. Still open: how are member-to-member transfers handled? |
| Precision | Integer DKP or fractional? Proposed 4 decimal places. Rounding during decay? |
| Award | Points per attendance tick, raid/boss, start/end, progression or bonus? Any cap? |
| Attendance | Count ticks, raids, or weighted points? What is the denominator and time zone? Who is eligible (bench, late, new recruits, inactive players)? How are simultaneous alts handled? |
| Loot | Who records and approves a purchase? Zero-cost items, offspec, rot, leader discretion? Can cost exceed balance? |
| Negative balances | Allow, reject or bounded floor? How do simultaneous purchases, refunds and decay behave? |
| Corrections | Who can request and approve? Can an officer approve their own correction? Preserve original facts and compensating entries. |
| Decay | None, periodic percentage or another model? Trigger, timing, grace, rounding, negative balances and reversals. |
| Adjustments | Required reason, limits, dual approvals, effective date, backdating and disputes. |
| Membership | Which Discord roles map to local permissions? Invite, recruitment, inactive and departure policies? |
| Reporting | Define earned, spent, lifetime, attendance windows, timezone and visibility of officer notes. |
| Imports | Obtain sanitized samples of actual Live output for raidlist/guild; define source, time, duplicate detection and unknown characters. |
| Data retention | How long to retain imports, audit data, correction reasons and backups? Who can export data? |
| Identity | Character rename rules; stable internal IDs; historical aliases; server transfers and shared pools. |

## Candidate roles (not approved)
- Member: authorized standings, own character data, raid/loot history and corrections.
- Officer: member capabilities plus scoped raid imports and loot entry.
- DKP admin: approved correction, adjustment, rule-management powers.
- Guild admin: membership, role management and configuration.

Separate permission checks for every action; decide whether audit and exports are member-visible. No implicit superuser through Discord nickname or role string.

## Policy versioning
Persist immutable versioned rules with effective date, actor, validated settings and reason. New transactions store the applied rule version. Decide separately whether corrections use original rules or a newer version. Never silently rewrite history.
