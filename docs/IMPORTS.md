# EverQuest imports

## Temporary protected EQdkp Plus snapshot

The backend can serve a private, administrator-provided snapshot to explicitly
approved Discord users who are still members of the configured Discord server.
This is a temporary, single-guild mechanism, not the planned local membership
and permissions system. Access is denied when it is not configured.

Store the text file outside the repository and restrict filesystem access to the
backend user. Configure the absolute path and approved Discord user IDs in
`config.ini`:

```ini
[standings]
snapshot_path=/absolute/private/path/standings.tsv
viewer_discord_ids=DISCORD_USER_ID_1,DISCORD_USER_ID_2
```

`STANDINGS_SNAPSHOT_PATH` and `STANDINGS_VIEWER_IDS` override those values.
Restart the backend after changes; removing an ID takes effect after restart.
The configured bot token must be valid and the bot must be in the configured
server for the per-request membership check. Login alone does not grant access.
## Deploying character links

Character links and main-change approvals are stored in MariaDB. After pulling,
from the repository root:

```bash
npm install
npm run build
npm run -w backend db:setup
```

Then restart the backend. `db:setup` runs
`backend/prisma/profile-setup.sql`, which only creates missing tables. Back up
the database first. Do not use `prisma db push` for these tables on an existing
database. Admin approval requires `admin_role_id`, `server_id` and `bot_token`
under `[discord]`.

This snapshot is not synchronized, imported into the ledger or treated as an
authoritative roster. Never commit guild data. HTTP exposes session cookies and
standings on the network; use HTTPS before real deployment. Persistent guild
permissions and the audited import workflow below remain future work.

Target EverQuest Live (not assumed identical to Project 1999). Candidate sources: in-game `/outputfile raidlist` and `/outputfile guild` outputs. Obtain sanitized real samples from EiE before implementing parsers or declaring support. Do not rely on a guessed format or command syntax; verify in the client and document supported builds.

## Workflow
1. Authorized officer selects guild, raid/tick or roster context and file type.
2. Enforce size limits and text decoding; avoid execution, arbitrary paths or archive extraction. Compute SHA-256 and record parser version.
3. Parse into typed normalized data, report line-level errors, unsupported rows, duplicates and unknown names; reject ambiguous or unsupported format rather than guessing.
4. Resolve character IDs against guild and dated aliases; show preview of accounts, deduping, proposed awards and errors. Roster import may propose updates but never delete or merge records automatically.
5. Explicitly confirm with idempotency key and preview version/fingerprint; repeat authorization and validate that referenced raid, rules, account assignment and preview remain valid.
6. Transactionally create accepted facts, ledger entries and audit. Use target-scoped content hash, unique attendance account/tick and deterministic posting key. An identical file for another actual tick may be legitimate; require distinct target confirmation, not global hash rejection.
7. Return counts, warnings and resulting records; retry must not duplicate writes. A different payload for a previously used key is a conflict. Delete temporary files after expiry/commit under agreed retention policy.

## Proposed normalized attendance row
```json
{
  "characterName": "ExampleMage",
  "sourceLine": 2,
  "className": "Magician",
  "level": 130
}
```
This is synthetic normalized JSON, not a claimed real EQ file format. Add sanitized real fixture samples only with approval.

## Privacy and safety
Do not ingest unrelated chat, tells, account credentials or private logs. Limit upload size, parser resource usage, filenames and content; prevent CSV formula injection on exports. Do not expose raw files through web paths. No gameplay automation or process injection.

## Testing
Malformed UTF-8, BOM, CRLF/LF, tabs, blanks, long rows, duplicates, name collisions, unknown characters, stale preview, identical bytes across ticks, two officers concurrently committing and cross-guild attempts.
