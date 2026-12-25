# EverQuest imports

## Temporary EQdkp Plus snapshot viewer

The dashboard can display a pasted or locally selected text snapshot in the
current browser only. It accepts ranked member rows separated by tabs (rank may
be on its own line), with name, DKP and reported attendance as the first three
member fields. Extra columns are ignored. It displays the source's attendance
percentage and count without defining an attendance formula or time window.
Invalid input is rejected rather than partially displayed.

The snapshot is not sent to the server, shared, persisted, synchronized,
imported into the ledger or treated as an authoritative roster. It disappears
on refresh. Do not commit guild data or use this preview as a substitute for
the authorized, audited import workflow below.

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
