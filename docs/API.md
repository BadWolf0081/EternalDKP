# Proposed HTTP API (not implemented)

JSON over same-origin HTTPS. Version prefix /api/v1. Guild-scoped routes use /guilds/:guildId; enforce membership and permission per resource. Never trust client-supplied actor, calculated balance or guild ownership. Dates ISO 8601 UTC; DKP amounts decimal strings. Error responses include safe code/message/requestId, no stack traces. Pagination with bounded limit and stable cursor. Idempotency-Key required on consequential POSTs; bind to guild, operation, actor/payload fingerprint.

| Method | Path (after /api/v1) | Purpose |
|---|---|---|
| GET | /auth/discord | Begin OAuth |
| GET | /auth/discord/callback | Validate state and exchange code |
| POST | /auth/logout | Revoke session |
| GET | /me | Current user and authorized guilds |
| GET | /guilds/:guildId/standings | Ledger-derived standings |
| GET | /guilds/:guildId/accounts/:accountId/ledger | Transaction history |
| POST | /guilds/:guildId/ledger/adjustments | Authorized adjustment with reason |
| POST | /guilds/:guildId/ledger/:entryId/reversal | Compensating entry |
| GET, POST | /guilds/:guildId/raids | List or create raids |
| GET | /guilds/:guildId/raids/:raidId | Raid detail |
| POST | /guilds/:guildId/raids/:raidId/ticks | Authorized manual tick |
| POST | /guilds/:guildId/imports/preview | Validate and preview file |
| POST | /guilds/:guildId/imports/:importId/commit | Confirm preview |
| GET | /guilds/:guildId/attendance | Windowed attendance |
| POST | /guilds/:guildId/attendance-requests | Correction request |
| POST | /guilds/:guildId/attendance-requests/:id/resolve | Officer review |
| GET, POST | /guilds/:guildId/loot | Search or manually record loot |
| POST | /guilds/:guildId/loot/:lootId/reversal | Reverse award |
| GET | /guilds/:guildId/characters | Roster |
| POST | /guilds/:guildId/characters/:id/assignments | Main/alt assignment |
| GET, POST | /guilds/:guildId/rules | View or publish new rule version |
| GET | /guilds/:guildId/audit | Authorized audit search |
| GET | /guilds/:guildId/exports/:type | Authorized CSV export |

Manual loot request candidate:
```json
{"raidId":"<uuid>","itemId":"<uuid>","characterId":"<uuid>","cost":"4.5000","reason":"Officer-entered loot award"}
```
Resolve recipient account and applicable rules server-side, confirm with idempotency key, and atomically write award, debit (if paid) and audit. No auction or bid endpoints.

HTTP status: 400 invalid request, 401 unauthenticated, 403 unauthorized (or scoped 404 to avoid enumeration), 404 missing, 409 conflict/stale preview, 429 throttled, 500 generic server error. Endpoint names and payloads may evolve with Phase 1 API review.
