# OpenRaidDKP

A proposed modern, self-hosted DKP and raid management platform for **EverQuest Live**. First deployment target: Echoes In Eternity (EiE), Povar server.

This is a documentation-first starter repository, not a working application. It contains the agreed scope, proposed architecture, a draft relational schema, a local database Compose configuration and empty implementation directories. No application dependencies have been installed, no live guild data is included, and nothing has been deployed.

## Start here (Windows / VS Code / Codex)

1. Create a private GitHub repository named `OpenRaidDKP` (optional README; avoid adding a conflicting license).
2. Clone it locally and open it in VS Code:

   ```powershell
   git clone https://github.com/YOUR_USERNAME/OpenRaidDKP.git
   cd OpenRaidDKP
   code .
   ```

3. Extract the contents of the starter ZIP directly into the clone's root (the directory containing `.git`). If prompted to overwrite an automatically generated README or gitignore, review the differences first. The archive contains no `.git` directory.
4. Install Git, a supported Node.js LTS version, Docker Desktop (with Compose), and the VS Code Codex extension. See [Codex IDE setup](https://developers.openai.com/codex/ide/).
5. Open Codex and paste the prompt from [docs/CODEX_START.md](docs/CODEX_START.md).
6. Confirm the unresolved guild policy questions in [docs/GUILD_RULES.md](docs/GUILD_RULES.md) before building the points engine.
7. Review and commit the starter files:

   ```powershell
   git status
   git add .
   git diff --cached --stat
   git commit -m "Initialize OpenRaidDKP project specification"
   git push
   ```

Only run the push after checking the remote and staged files. Do not put a real `.env`, guild roster, raid dumps or logs in Git.

## Local database (optional)

The included Compose file starts **MariaDB only**, with a named volume and a loopback-bound development port. Copy `.env.example` to `.env`, change all placeholder database passwords and match DATABASE_URL to them (URL-encode special characters as needed). From the repository root:

```powershell
Copy-Item .env.example .env
# Edit .env before continuing
docker compose --env-file .env -f docker/compose.dev.yml up -d
docker compose --env-file .env -f docker/compose.dev.yml ps
docker compose --env-file .env -f docker/compose.dev.yml down
```

The application is not runnable yet; no migrations have been created. Do not run `down -v` unless you deliberately want to delete the development database volume. Never use this development configuration in production.

## Scope

- Guild roster and main/alt management
- Discord sign-in and guild-scoped roles
- Append-only DKP ledger, standings, corrections, balances and history
- Raid records, attendance ticks, EverQuest imports and attendance reports
- Officer-entered loot awards and DKP purchases
- Auditing, exports, backups and restore procedures
- Configurable rules; one initial guild, architecture ready for more

**Not in initial release: live bidding, auctions, Socket.IO, real-time bidding, auction scheduling or bid storage.** An auction module can be designed later.

## Project files

| File | Purpose |
|---|---|
| AGENTS.md | Persistent coding instructions for Codex |
| REQUIREMENTS.md | Scope, acceptance criteria and non-goals |
| ARCHITECTURE.md | Proposed stack, boundaries and operating model |
| ROADMAP.md | Phases, entry/exit criteria and progress |
| docs/GUILD_RULES.md | Decisions requiring guild input |
| docs/DATA_MODEL.md | Relational design and consistency invariants |
| database/prisma/schema.prisma | Proposed Prisma schema; not migrated or runtime-validated |
| docs/IMPORTS.md | Raid and roster import contract |
| docs/API.md | Proposed HTTP API |
| docs/SECURITY.md | Security and audit checklist |
| docs/REFERENCES.md | Reference repositories and license cautions |
| docs/DEPLOYMENT.md | Future CentOS/nginx deployment notes |
| docs/CODEX_START.md | Prompt for the first Codex task |

## License and status

Private development initially. MIT is a proposed license for original project code if the owner elects to release it; no license has been finalized. Do not copy third-party implementation code until its license and compatibility have been reviewed.

Project status: specification only (Phase 0). See ROADMAP.md.
