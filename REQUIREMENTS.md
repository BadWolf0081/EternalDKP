# Product requirements

## Confirmed project direction

- Original web application for EverQuest Live; initial guild Echoes In Eternity (EiE), Povar.
- Self-hosted; initial stack as specified in README and ARCHITECTURE.
- Append-only DKP ledger, configurable guild rules, attendance imports, manually recorded loot purchases, audit history and security requirements.
- Built using VS Code, Codex and GitHub. No external repository creation or deployment as part of the starter.
- Live bidding, auctions and Socket.IO are future work, excluded from first release.

## Proposed feature baseline

These features were discussed as intended scope, but detailed operation is not yet approved. The launch priorities in ROADMAP.md are proposals.

| Area | Functional acceptance criteria |
|---|---|
| Sign-in | Member signs in through Discord OAuth2. Authenticated users without an authorized guild membership have no guild access. Officer and admin actions require server-side permission checks. |
| Roster | Officers import guild rosters and review previews. Members can be associated with one or more characters and a DKP account; main/alt status can be viewed and changed with history retained. Deactivation does not erase past records. |
| Standings | Users can see current balance, lifetime credits/debits and categorized transactions. Filters and pagination work. Balance reconciles exactly to posted ledger entries. |
| DKP rules | Versioned configurable values for awards, decay, balance policy and attendance calculation, subject to guild approval. Changes apply prospectively by default. |
| Raids | Officers create a raid and one or more attendance ticks. Supported raid dumps are previewed and mapped to known guild characters. Duplicate input does not create duplicate awards. |
| Attendance | Display 30/60/90/180/365-day attendance with numerator/denominator and a documented formula, including policy for eligible/missed ticks. Member correction requests can be reviewed and resolved once. |
| Loot | Officer selects raid, item, recipient and amount; confirms a manual award. Saving creates loot, debit and audit atomically, unless explicitly modeled as zero-cost loot. A reversal preserves original records. No bid entry or auction flow. |
| Loot history | Search/filter by character, item, raid, expansion and date when those attributes exist. Item names may initially be entered manually. |
| Audit | View a guild-scoped trail of officer actions, including actors, times, action, references, reason and request ID. Ordinary users cannot modify audit data. |
| Administration | Configure roles and rules, archive inactive guild resources, export authorized CSV data, run backup and restore exercises. |
| Wishlists | Proposed post-core enhancement: member-maintained desired raid items; never grants auction/bid privileges. |
| Discord integration | OAuth2 authentication first; notification bot and deeper integration later, no message scraping. |

## Nonfunctional targets (proposed)
- Deploy on a single host with Docker Compose; no required commercial services.
- Desktop-first responsive, accessible interface. Clear error states; never imply a successful DKP write before commit.
- Guild-scoped database access and permissions; schema supports multiple guilds but public self-service guild onboarding is not a launch requirement.
- Paginate large histories; indexes on guild/account/date and raid/date lookups.
- Exact, reproducible point and attendance calculations.
- Repeatable schema migrations, backup/restore, and operational documentation.
- No raw uploaded logs retained by default after import validation; retention policy to be agreed.

## Explicit non-goals
- Live bidding, auctions, bid queues, websocket infrastructure or Socket.IO.
- Automated gameplay, client injection or memory reading.
- Recreating a proprietary interface or shipping other projects' code without license review.
- Scraping game data or assuming access to an external item database.
- Financial transactions, payments, public SaaS billing or unrestricted multitenant registration.

## Open decisions
See docs/GUILD_RULES.md. No initial DKP values, tick amounts, decay rate, raid eligibility formulas, balance floors, bidding policies or officer-role mappings have been supplied. Do not invent them for production.
