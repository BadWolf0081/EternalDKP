# EternalDKP Development Status

## ✅ Completed (Phase 0-1)

### Core Infrastructure
- [x] Project initialized as npm workspace (Node 24 LTS)
- [x] Frontend: React + TypeScript + Vite + Tailwind + shadcn/ui
- [x] Backend: Express + TypeScript with structured logging
- [x] Shared package for types and utilities
- [x] Git repository with `.gitignore` protecting secrets

### Configuration System
- [x] `config.ini.example` template with all settings
- [x] `backend/src/config.ts` reads from env vars or config.ini
- [x] Priority system: Env vars > config.ini > defaults
- [x] Discord OAuth2 and bot token configuration
- [x] Database connection settings (MariaDB)
- [x] Server, logging, API, features, and limits configuration
- [x] All TypeScript type errors resolved

### Demo Application
- [x] Loot tracking table in React frontend
- [x] Mock API endpoints removed; public data comes from `/api/standings`
- [x] Health check endpoint (`/health`)
- [x] Config debug endpoint (`/config` in development only)
- [x] Express backend running on port 5000
- [x] Frontend dev server running on port 5173

### Documentation
- [x] README.md with Docker and non-Docker setup instructions
- [x] Database schema in Prisma (schema.prisma exists but not yet migrated)
- [x] .gitignore protecting config.ini and secrets
- [x] GETTING_STARTED.md with quick-start guide

### Docker & Deployment
- [x] docker-compose.yml with MariaDB service
- [x] Dockerfile for backend (ready to use)
- [x] Dockerfile for frontend (ready to use)
- [x] Environment variable documentation in docker-compose.yml

---

## 🚀 Ready for Next Steps

### Immediate (Next Session)
To connect to real MariaDB and start building database features:

1. **User provides MariaDB credentials** (host, port, user, password)
2. **Copy config.ini from template:**
   ```bash
   cp config.ini.example config.ini
   # Edit config.ini with MariaDB credentials
   ```
3. **Push database schema:**
   ```bash
   npm -w @eternaldkp/backend run db:push
   ```
4. **Seed test data:**
   ```bash
   npm -w @eternaldkp/backend run db:seed
   ```
5. **Switch backend to use Prisma instead of mock data**
6. **Test API endpoints return real data**
7. **Update frontend to handle real database responses**

### Commands Reference

**Development:**
```bash
npm run dev --workspaces       # Start both backend and frontend
npm run build --workspaces     # Build both packages
npm -w @eternaldkp/backend run db:push    # Create/update DB schema
npm -w @eternaldkp/backend run db:seed    # Populate test data
npm -w @eternaldkp/backend run db:studio  # Prisma Studio GUI
```

**Docker:**
```bash
# Start MariaDB only (or with backend)
docker-compose up -d

# Stop all services
docker-compose down
```

---

## 📋 Configuration Priority System

### Environment Variables (Highest Priority)
Used by Docker Compose and CI/CD:
```bash
DATABASE_URL=mysql://user:pass@host:3306/db
DISCORD_CLIENT_ID=...
DISCORD_BOT_TOKEN=...
```

### config.ini (Fallback for Local Dev)
```ini
[database]
host=your.mariadb.host
user=eternaldkp
password=your-secure-password
database=eternaldkp

[discord]
client_id=your-discord-app-id
bot_token=your-bot-token
```

### Hardcoded Defaults
- Server port: 5000
- Environment: development
- CORS origins: http://localhost:5173, http://localhost:3000
- Log level: info
- Database: 127.0.0.1:3306

---

## 🔐 Security Notes

- ✅ `config.ini` is in `.gitignore` (never committed)
- ✅ All secrets must be in environment or config.ini
- ✅ `/config` endpoint only available in development mode
- ⚠️ Production must use environment variables only
- ⚠️ Never commit Discord tokens, database passwords, or secrets

---

## 📦 Project Structure

```
EternalDKP/
├── backend/                    # Express + TypeScript
│   ├── src/
│   │   ├── index.ts           # Main server entry
│   │   ├── config.ts          # Configuration system
│   │   └── db.ts              # Prisma client (future)
│   ├── prisma/
│   │   └── schema.prisma      # Database schema
│   └── package.json
├── frontend/                   # React + Vite + Tailwind
│   ├── src/
│   │   ├── pages/
│   │   ├── components/
│   │   └── App.tsx
│   └── package.json
├── shared/                     # Shared types
│   └── types/
├── config.ini.example         # Configuration template
├── docker-compose.yml         # Local dev database
└── README.md                  # Setup instructions
```

---

## 🎯 Next Major Features

1. **Database Integration** (Phase 2)
   - Migrate loot tracking to real database
   - Implement attendance tracking
   - Build balance calculation logic

2. **User Authentication** (Phase 3)
   - Discord OAuth2 login
   - Guild member verification
   - Permission system

3. **Officer Dashboard** (Phase 4)
   - Loot recording interface
   - Balance sheet viewing
   - Import/export functionality

4. **Raid Management** (Phase 5)
   - Raid creation and scheduling
   - Attendance tracking
   - Report generation

---

## 🐛 Known Issues

- None currently. Application builds cleanly and runs successfully.

---

## 📝 Git Commits

Recent commits:
```
fb41675 Fix TypeScript strict mode errors in config system
3ced7b0 docs: Add demo ready guide
e6c5fc5 Build: Working loot tracking demo (React + Express)
17afdc8 Save planning docs before cleanup
d325e46 Starter Repo
```

---

**Last Updated:** 2026-12-25
**Status:** Ready for database integration
**Next Step:** Provide MariaDB credentials and run db:push
