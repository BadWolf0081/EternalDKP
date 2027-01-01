# EverQuest imports

## Starting standings from EQdkp Plus

Visitors who are not logged in see only the names and current DKP of active
members. Attendance, character details, history and inactive members require
Discord login. Characters do not need a registered user.

### From an EQdkp Plus backup (recommended)

Download a database backup from the old site's admin panel, then run from the
repository root:

```sh
npm run import:standings -- /path/to/eqdkp-fbackup_<time>_<hash>.sql
```

Only the character, rank, raid, item and adjustment tables are read. There is one
row per main: alt DKP, attendance and loot are pooled into it, and alt names
remain searchable. Characters that EQdkp marks inactive are hidden until
"Show inactive" is ticked or they are searched for. DKP is
`raid values - item costs + adjustments`; decay (APA) is not supported.
Attendance covers the 30 days before the time in the backup filename. Dates use
the `America/New_York` timezone.

The backup holds private account data. Never commit it; delete server copies
after importing. Alternatively, import on another machine and copy only
`data/standings.tsv` to the server.

### Loading into MariaDB

Every import also writes `data/standings.sql`. Run it against the site's
database:

```sh
mariadb -u <user> -p <database> < data/standings.sql
```

It creates the `StandingsCharacter` table if needed and replaces its contents.
When that table has rows, the site shows them instead of the snapshot file, so
later imports need the SQL run again.

### From pasted rows

1. On the old site's points page, copy the member rows and save them as a UTF-8
   text file.
2. From the repository root run `npm run import:standings -- <file>`.

### Format and storage

Reload the page after importing; no restart is needed.

Each row is `rank, name, DKP, attendance`, tab-separated (the rank may be on its
own line). Attendance is `75% (3/4)` or `N/A`. The columns that follow on the
EQdkp points page (rank, class, last raid, last item, item date, type) are also
read; they are recognized by the class name, so rows without a standard class
show only name, DKP and attendance. An
invalid row or duplicate name rejects the whole file and leaves the current
standings unchanged. Each import replaces the standings and keeps the previous
file as `.bak`.

The data is stored in `data/standings.tsv` (ignored by Git). Override it with an
absolute `snapshot_path` under `[standings]` in `config.ini`, or
`STANDINGS_SNAPSHOT_PATH`. Never commit guild data. Use HTTPS before real
deployment.

These are displayed start values, not ledger entries. Posting them as
`OPENING_BALANCE` ledger entries remains future work.

## Full raid history

Importing a `.sql` backup also writes `data/history.sql` (characters, events,
raids, attendance, loot and adjustments). Load it the same way:

```sh
mariadb -u <user> -p <database> < data/history.sql
```

It creates the history tables if needed and **replaces** their contents. Once
loaded, standings are calculated from this history on each request (the
`StandingsCharacter` values and snapshot file are then ignored), with
attendance counted back from today: 30, 60 and 90 days, and since a
character's first raid. Events that EQdkp excludes from attendance are not
counted. The Raids, Items, Events and character pages require login. Item stats
and icons are looked up on Allakhazam as they are first viewed, then stored in
MariaDB, so the server needs outbound HTTPS. Where the backup lists an attendee twice on one raid, EQdkp pays it
twice; the extra amount is imported as a labelled adjustment.

Once raids have been uploaded or deleted, or loot entered or removed, on this
site, the script stops with a `HistoryImportGuard` constraint error instead of
undoing that. Always use a newly generated `history.sql`; older copies do not
have this protection.

## Character inventory upload

A member opens a character from Edit Profile and chooses the file written in
game by `/outputfile inventory` (`Name_server-Inventory.txt`). The browser reads
only the worn slots and their augments; bags, bank, depot and key rings are not
sent. Each upload replaces that character's equipment. Only the member the
character is linked to can upload; any logged-in member can view it.

## Raid dump uploads

Admins upload a raid dump from **Admin → Upload a raid dump**: a tab-separated
file of group number, name, level, class and an optional flag such as
`Raid Leader` (group and flag are ignored). Typing a previous raid name fills in
its last DKP value. The page previews the result before posting.

- Each DKP pool is paid once, to its main, even if only an alt attended or
  several of its characters did.
- A registered alt that is new to the roster is added without approval and only
  its main is paid.
- Any other unknown name is added with 0 DKP until an admin approves it as a
  main (it then receives the DKP it was held), marks it as an alt (its main
  receives the DKP unless already paid for that raid) or rejects it.
- A member adding an alt that already has its own history needs admin approval
  before the pools are shared. Unlinking the alt separates them again.
- Once a main is linked, alts set on the old site are added to the member's
  profile. Unlinking one of them also separates its DKP pool.
- Retrying a submission does not post it twice, and the same raid name and
  attendees within 12 hours is refused unless marked as a separate raid.

Admins add loot with **Add item** on a raid page: character, item name and base
price, with an optional 35% or 65% discount (neither selected by default).
Previous characters and items autocomplete, and an item fills in its last base
price. Imported history records only what was paid, so the page says when a
price comes from it. The charge counts against the character's shared pool;
balances are not checked. **Remove** returns the DKP and keeps a copy in
`LootRemoval`. Admins see removed items on the character's page, where **Undo
removal** restores the item and charges the DKP again.

**Admin → DKP adjustments** adds or removes DKP for the selected members, as a
fixed amount each or a percentage of their current DKP (zero and negative
balances are skipped by percentages). The reason appears on each character page.
There is no delete; post an opposite adjustment to correct a mistake.

**Admin → DKP decay** is off by default. When on, the backend checks at startup,
hourly and on save, and posts "Inactivity decay" adjustments to members whose
pool has not raided for the set number of days.

Admins can delete a raid from its page, which removes its attendance and DKP.
A raid with loot or adjustments cannot be deleted. A copy of each deleted raid,
with who deleted it, is kept in `RaidDeletion`.

## Loot from an EverQuest log

**Import loot from log** on a raid page reads `--Name has looted ... from ....--`
lines from `eqlog_Name_server.txt` ("You" is that name). The file is read in the
browser; only the items imported are sent. It lists loot from the raid's day by
attendees, ticks items that have a DKP price, and charges nothing until
confirmed. Importing the same log line again does not charge twice. Looters not
on the roster are listed so someone who can manage characters can add each as an
alt or a new main.

## Database versions and character links

Character links, logins and imported standings are stored in MariaDB. After
pulling, from the repository root:

```bash
npm install
npm run build
```

Then restart the backend. On startup it applies any new files in
`backend/prisma/schema-versions/` and records each in the `SchemaVersion` table,
so schema updates keep existing data and need no re-import. The backend stops if
an upgrade fails. `npm run -w backend db:setup` runs the same upgrade without
starting the site. Back up the database before upgrading.

To change the schema, add the next numbered SQL file (safe to run twice, since
MariaDB commits DDL immediately), update `backend/prisma/profile.prisma`, and
never edit a released file. Do not use `prisma db push` on an existing database.

`DiscordUser` lists everyone who has logged in, with their linked main and alts.
`LoginSession` holds hashed session tokens. Admins can unlink a wrongly claimed
character from the site; unlinking a main removes all of that member's links,
and each removal is recorded in `CharacterUnlink`. Admin approval requires
`admin_role_id`, `server_id` and `bot_token` under `[discord]`.

**Admin → Officer permissions** (admin role only) picks the guild rank and Discord
role for Officer and Junior Officer, and what each may manage. Both start with no
role and no permissions. Anyone claiming an officer or junior officer character
waits under Alt approvals until an admin verifies it.

## Planned EverQuest file imports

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
