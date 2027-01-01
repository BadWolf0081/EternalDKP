# EternalDKP

A self-hosted, modern DKP and raid management platform for EverQuest Live.

**Target Guild**: Echoes In Eternity (Povar server)

---

## 📋 Current Status

**Discord login is available for testing only.** Profiles and sessions are
in-memory, and database persistence and guild-scoped authorization remain
unfinished. See [Discord login setup](docs/DISCORD_AUTH_SETUP.md).

---

## 🚀 Quick Start (Choose One)

### Option 1: Docker (Recommended)

```bash
# 1. Clone and install
git clone https://github.com/BadWolf0081/EternalDKP.git
cd EternalDKP
npm install

# 2. Start MariaDB (creates user, database, tables automatically)
docker-compose up -d

# 3. Start backend and frontend
npm -w @eternaldkp/backend start &
npm -w @eternaldkp/frontend run preview

# 4. Open browser
# Backend API:  http://localhost:5000
# Dashboard:    http://localhost:5173
```

**That's it.** Docker handles MariaDB setup. No manual database config needed.

---

### Option 2A: Non-Docker with Development Mode

**Prerequisites:**
- Node.js 24+ LTS
- MariaDB 11.4+ running locally

**Steps:**

```bash
# 1. Clone and install
git clone https://github.com/BadWolf0081/EternalDKP.git
cd EternalDKP
npm install

# 2. Create database and user in MariaDB
mysql -u root -p
```

```sql
CREATE DATABASE eternaldkp CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'eternaldkp'@'localhost' IDENTIFIED BY 'yourpassword';
GRANT ALL PRIVILEGES ON eternaldkp.* TO 'eternaldkp'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

```bash
# 3. Create config.ini from template
cp config.ini.example config.ini

# 4. Edit config.ini with your MariaDB credentials
# [database]
# host=127.0.0.1
# port=3306
# user=eternaldkp
# password=yourpassword
# database=eternaldkp

# 5. Run migrations to create tables
cd backend
npx prisma db push

# 6. Seed test data (optional)
npm run db:seed

# 7. Start both services (hot-reload mode)
npm run dev --workspaces
```

---

### Option 2B: Non-Docker with PM2 (Production-Ready)

**Prerequisites:**
- Node.js 24+ LTS
- MariaDB 11.4+ running locally
- PM2 installed globally

**Install PM2:**

```bash
npm install -g pm2
```

**Steps:**

```bash
# 1-6. Same as Option 2A above (clone, install, database, config, migrate)

# 7. Build production bundles
npm run build --workspaces

# 8. Start with PM2
pm2 start ecosystem.config.js

# View running processes
pm2 list

# View logs
pm2 logs

# View specific app logs
pm2 logs backend
pm2 logs frontend

# Stop all
pm2 stop all

# Restart all
pm2 restart all

# Delete from PM2
pm2 delete all

# Monitor CPU/Memory usage
pm2 monit

# Save startup script (auto-start after reboot)
pm2 startup
pm2 save
```

**What PM2 Provides:**
- ✅ Automatic restart on crash
- ✅ Process monitoring (CPU, memory)
- ✅ Centralized log management
- ✅ Auto-start on system reboot (`pm2 startup && pm2 save`)
- ✅ Cluster mode for multi-core scaling (optional)
- ✅ Graceful shutdown and reload

**Ecosystem Config:**

The included `ecosystem.config.js` runs:
- Backend (Express on port 5000)
- Frontend (Vite preview on port 4173)

Both are managed by a single PM2 command.

📖 **Full PM2 guide**: See [docs/PM2_GUIDE.md](docs/PM2_GUIDE.md) for:
- Detailed command reference
- Troubleshooting
- Auto-restart on reboot
- Cluster mode scaling
- Production deployment

---

## 📋 Configuration

### Environment Variables (Recommended for Docker)

Set in `docker-compose.yml`:

```yaml
environment:
  NODE_ENV: development
  PORT: 5000
  DATABASE_URL: mysql://eternaldkp:password@mariadb:3306/eternaldkp
  DISCORD_CLIENT_ID: your-discord-app-id
  DISCORD_CLIENT_SECRET: your-discord-secret
  DISCORD_BOT_TOKEN: your-bot-token
  SECRET_KEY: your-session-secret-key
```

### Config File (For Local Development)

Create `config.ini` from template:

```bash
cp config.ini.example config.ini
```

Then edit `config.ini`:

```ini
[database]
host=127.0.0.1
port=3306
user=eternaldkp
password=your_password
database=eternaldkp

[discord]
client_id=your-discord-app-id
client_secret=your-discord-secret
bot_token=your-bot-token

[server]
env=development
port=5000
secret_key=your-session-secret
```

**Priority:**
1. Environment variables (highest)
2. `config.ini` file
3. Defaults

---

## 🛠️ Development

### Install Dependencies

```bash
npm install
```

### Run Backend (Development)

```bash
cd backend
npm run dev
```

Runs with hot reload on file changes (uses `tsx watch`).

### Run Frontend (Development)

```bash
cd frontend
npm run dev
```

Runs Vite dev server with hot module replacement.

### Build Production

```bash
npm run build
```

Creates optimized bundles in `backend/dist` and `frontend/dist`.

### Database Migrations

```bash
cd backend

# Apply pending migrations
npx prisma db push

# Generate Prisma client
npx prisma generate

# View database in GUI
npx prisma studio

# Seed test data
npm run db:seed
```

---

## 📊 Database

**Provided Schema:**
- Users (Discord OAuth)
- Guilds (raid organization)
- DKP Accounts (player tracking)
- Characters (character names)
- Raids (raid events)
- Loot Awards (what dropped, who got it, cost)
- Ledger Entries (DKP transactions, immutable)
- Audit Log (all actions)

**Key Features:**
- Guild-scoped multi-tenancy
- Immutable ledger (no deletes, only correcting transactions)
- Fixed-point decimal math (no floating-point rounding errors)
- Full audit trail of all DKP changes

---

## 🌐 Network Access (Multi-Device)

### Access Frontend from Another PC

The frontend now listens on all network interfaces (0.0.0.0), so you can access it from any PC on your local network.

**Find your computer's IP address:**

```bash
# Linux/Mac
ifconfig | grep "inet "

# Windows PowerShell
ipconfig
```

**Access from another PC:**

```
http://<your-computer-ip>:5173
http://<your-computer-ip>:4173  (production build)
```

**Example:**
If your computer's IP is `192.168.1.100`:
- Dev mode: http://192.168.1.100:5173
- Production: http://192.168.1.100:4173
- API: http://192.168.1.100:5000

### CORS Configuration

The Vite development and preview servers proxy `/auth` and `/api` to the
backend so browser requests are same-origin. Set `app_origin` to the exact URL
used by the browser and register its callback as described in
[Discord login setup](docs/DISCORD_AUTH_SETUP.md). CORS settings apply to
separate-origin clients; they do not configure the OAuth callback.

The backend's default CORS settings allow requests from:
- `http://localhost:5173` (local dev)
- `http://localhost:3000` (local alt)
- `http://0.0.0.0:5173` (network access)

To allow other origins, edit `config.ini`:

```ini
[api]
cors_origins=http://localhost:5173,http://192.168.1.100:5173,http://your-ip:5173
```

---

## 🔗 API Endpoints

**Standings:**
- `GET /api/standings` - DKP standings (names and current DKP only when not logged in)
- `GET /api/history/{raids,raids/:id,items,events,characters/:name}` - Raid history (login required)

**Health:**
- `GET /health` - System status

---

## 🐳 Docker Compose

Includes:
- **MariaDB 11.4** - Database with automatic initialization
- **Health checks** - Auto-restart on failure
- **Persistent volumes** - Data survives container restarts
- **Environment variables** - Easy configuration

```bash
# Start all services
docker-compose up -d

# View logs
docker-compose logs -f mariadb

# Stop all services
docker-compose down

# Remove data (careful!)
docker-compose down -v
```

---

## 📂 Project Structure

```
├── backend/
│   ├── src/
│   │   └── index.ts           # Express server
│   ├── prisma/
│   │   └── schema.prisma      # Database schema
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── src/
│   │   ├── App.tsx            # Main React component
│   │   ├── main.tsx           # Entry point
│   │   └── index.css          # Tailwind
│   ├── index.html
│   ├── vite.config.ts
│   ├── package.json
│   └── tsconfig.json
├── shared/
│   ├── src/
│   │   └── index.ts           # Shared types
│   └── package.json
├── config.ini.example         # Configuration template
├── package.json               # Root workspaces
├── docker-compose.yml         # Docker setup
└── .nvmrc                     # Node version
```

---

## 🔐 Security

- ✅ SQL injection prevention (Prisma parameterized queries)
- ✅ CORS configured properly
- ✅ TypeScript strict mode (no `any` allowed)
- ✅ Secrets in `config.ini` (never committed)
- ✅ Fixed-point math (no precision loss)
- ✅ Immutable ledger (append-only)

**Never commit:**
- `config.ini` (use `.gitignore`)
- `.env` files
- Secrets or tokens

---

## 🧪 Testing

```bash
# Type check everything
npm run type-check

# Lint code
npm run lint
```

---

## 📝 Configuration Reference

See `config.ini.example` for all available settings:

| Setting | Type | Default | Purpose |
|---------|------|---------|---------|
| `DATABASE_URL` | string | mysql://... | MariaDB connection |
| `DISCORD_CLIENT_ID` | string | - | Discord OAuth app ID |
| `DISCORD_CLIENT_SECRET` | string | - | Discord OAuth secret |
| `DISCORD_BOT_TOKEN` | string | - | Discord bot token |
| `SECRET_KEY` | string | - | Session encryption key |
| `PORT` | number | 5000 | Backend port |
| `NODE_ENV` | string | development | Node environment |

---

## 🎯 Next Features

- [ ] Discord OAuth login (Phase 2)
- [ ] Raid creation & management (Phase 2)
- [ ] Officer approval workflows (Phase 3)
- [ ] File import (raid lists, rosters) (Phase 4)
- [ ] Advanced reports & analytics (Phase 5)

---

## 📞 Support

For issues, questions, or feature requests, open a GitHub issue.

---

**Node.js**: 24+ LTS  
**Package Manager**: npm  
**Database**: MariaDB 11.4+  
**License**: TBD

