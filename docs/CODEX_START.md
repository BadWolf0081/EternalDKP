# First prompt in Codex for VS Code

Copy the following into a new Codex session at the repository root.

> Read AGENTS.md, README.md, REQUIREMENTS.md, ARCHITECTURE.md, ROADMAP.md and all docs/ files. Inspect database/prisma/schema.prisma and docker/compose.dev.yml.
>
> We are building OpenRaidDKP, an original, modern, self-hosted DKP and raid management platform for EverQuest Live. The first guild is Echoes In Eternity on Povar; eventual deployment is to my CentOS Stream 10 server.
>
> Review the starter documents and draft database schema. Propose Phase 1 implementation tasks, exact compatible dependency choices (verify official documentation), a local development workflow, migration approach, and tests. Identify data integrity, tenancy, authentication, environment and guild-policy concerns. Distinguish agreed requirements from proposals. Don't implement unresolved DKP policies.
>
> The initial release is manual loot only: do not add auctions, live bids, Socket.IO or real-time bidding. Plan a basic REST API, React UI and MariaDB through Prisma.
>
> Begin with a plan and wait for my approval before writing application code. Do not deploy, push to GitHub, create a repository, touch production infrastructure, or use real guild data without explicit approval. Keep AGENTS.md, ROADMAP.md and docs/DECISIONS.md up to date as we proceed. Report tests actually run and any limitations.

Subsequent sessions: ask Codex to read AGENTS.md and ROADMAP.md, inspect git status and relevant recent commits, and resume the next incomplete approved task. Do not start unrelated phases.
