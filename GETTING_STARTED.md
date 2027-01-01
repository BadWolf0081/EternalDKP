# EternalDKP - Working Demo

> **Outdated:** the mock `/api/loots` and `/api/balances` endpoints were removed. See README.md.

A simple, working demonstration of the EternalDKP loot tracking system.

**What's included:**
- ✅ React frontend with Tailwind CSS
- ✅ Express backend with mock data (no database needed for demo)
- ✅ Loot tracking table with real-time data
- ✅ Account balance display
- ✅ Full TypeScript strict mode

## Quick Start

```bash
# Install all dependencies (once)
npm install

# Terminal 1: Start backend (port 5000)
npm -w @eternaldkp/backend start

# Terminal 2: Start frontend (port 5173)
npm -w @eternaldkp/frontend run preview
```

Then open:
- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:5000/api/loots

## What You're Looking At

**Dashboard:**
- 3 account balances (Account1, Account2, Account3)
- Recent loot awards table
- Item names, recipients, DKP costs, timestamps

**Backend:**
- `/api/loots` - GET loot history
- `/api/loots` - POST new loot award
- `/api/balances` - GET account balances
- `/health` - System health check

## Next Steps

The demo uses **mock data**. To add a real database:

1. Start MariaDB (via Docker or local install)
2. Run `npx prisma db push` in `backend/`
3. Update `backend/src/index.ts` to use Prisma client
4. Run `npm -w @eternaldkp/backend run db:seed`

---

**Node.js**: 24+ LTS  
**Package Manager**: npm workspaces  
**Demo Mode**: Yes - no database required to see it working
