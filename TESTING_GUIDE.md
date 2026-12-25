# Testing Guide: Running EternalDKP with Discord Bot

This guide walks you through running EternalDKP in a **testing/staging environment** with Discord bot integration via PM2.

---

## Architecture Overview

**EternalDKP uses ONE PM2 process** that runs both the backend server AND the Discord bot together:

```
pm2 start
├─ backend (Express server + Discord bot)
│  ├─ Listens on :5000
│  ├─ Loads config from config.ini / environment variables
│  ├─ Starts Discord bot if DISCORD_BOT_TOKEN is set
│  └─ Logs to logs/backend.log and logs/backend-error.log
└─ frontend (Vite preview server)
   ├─ Listens on :4173
   └─ Logs to logs/frontend.log
```

**No separate bot service is needed** — the bot gracefully handles missing/invalid tokens and won't crash the backend if it fails to connect.

---

## Prerequisites

### 1. Node.js & PM2

```bash
# Verify Node.js LTS (24.x recommended)
node --version
npm --version

# Install PM2 globally
npm install -g pm2
pm2 -v
```

### 2. Discord Application Setup

You need a Discord application with OAuth2 and a bot token:

1. Go to [Discord Developer Portal](https://discord.com/developers/applications)
2. Click **"New Application"**
3. Name: "EternalDKP (Testing)"
4. Go to **"OAuth2"** → **"General"**
   - Copy **Client ID** (you'll need this)
5. Go to **"OAuth2"** → **"Client Secret"**
   - Click **Reset Secret** and copy it (you'll need this)
6. Go to **"Bot"**
   - Click **"Add Bot"**
   - Under **TOKEN**, click **Reset Token** and copy it (you'll need this)
7. Under **"Privileged Gateway Intents"**, enable:
   - ✅ **Server Members Intent** (to verify guild membership)
   - ✅ **Message Content Intent** (for future commands)
8. Go to **"Installation"** → **"Installation Settings**
   - Set **Install Link** to Discord (default)
9. Add bot to your test Discord server:
   - In "Bot" section, copy the **OAuth2 URL** or use: `https://discord.com/api/oauth2/authorize?client_id=YOUR_CLIENT_ID&permissions=0&scope=bot`
   - Open the link, select your test server, authorize

### 3. Discord Server & Role Setup

1. Get your **Server ID**:
   - Right-click your test server name → **Copy Server ID**
2. Get your **Admin Role ID**:
   - Right-click a role → **Copy Role ID** (enable Developer Mode: User Settings → Advanced → Developer Mode)
3. Assign the admin role to your test user (yourself)

---

## Configuration

### Create config.ini

```bash
cp config.ini.example config.ini
```

### Edit config.ini

```ini
[database]
host=127.0.0.1
port=3306
user=eternaldkp
password=changeme
database=eternaldkp

[discord]
# From Discord Developer Portal
client_id=YOUR_CLIENT_ID_HERE
client_secret=YOUR_CLIENT_SECRET_HERE
bot_token=YOUR_BOT_TOKEN_HERE

# From your test Discord server
server_id=YOUR_SERVER_ID_HERE
admin_role_id=YOUR_ADMIN_ROLE_ID_HERE

[server]
env=development
port=5000
secret_key=your-random-secret-key-here

[logging]
level=debug
format=text

[api]
rate_limit_requests=100
rate_limit_window_ms=60000
cors_origins=http://localhost:5173,http://localhost:5000
```

---

## Setup & Build

```bash
# 1. Install dependencies
npm install

# 2. Set up database
npm -w @eternaldkp/backend run db:push

# 3. (Optional) Seed test data
npm -w @eternaldkp/backend run db:seed

# 4. Build all packages
npm run build --workspaces

# 5. Create logs directory
mkdir -p logs
```

---

## Run with PM2 (Testing)

### Start Everything

```bash
pm2 start ecosystem.config.js
```

### Verify It's Running

```bash
pm2 list
```

Expected output:
```
┌────┬─────────────┬──────────┬────────┬────────────┐
│ id │ name        │ mode     │ ↺      │ status     │
├────┼─────────────┼──────────┼────────┼────────────┤
│ 0  │ backend     │ fork     │ 0      │ online     │
│ 1  │ frontend    │ fork     │ 0      │ online     │
└────┴─────────────┴──────────┴────────┴────────────┘
```

### Monitor Logs

```bash
# Real-time all logs
pm2 logs

# Backend only
pm2 logs backend

# Error logs only
pm2 logs --err

# Last 50 lines
pm2 logs --lines 50
```

---

## Testing Checklist

After starting with PM2, verify everything works:

### ✅ Backend Health

```bash
curl http://localhost:5000/health
```

Expected response:
```json
{
  "status": "ok",
  "environment": "development",
  "database": "127.0.0.1"
}
```

### ✅ Discord Bot Status

Check the backend logs:

```bash
pm2 logs backend
```

Should show:
```
✅ Discord Bot ready as: YourBotName#1234
📊 Servers: 1
```

If you see:
```
⚠️  Discord bot not configured (DISCORD_BOT_TOKEN missing)
```

Then `DISCORD_BOT_TOKEN` isn't set. Check your config.ini or environment variables.

### ✅ Frontend Page

Open in browser:
```
http://localhost:5173
```

Should see the login page.

### ✅ API Endpoints

```bash
# Get mock loot data
curl http://localhost:5000/api/loots

# Get mock balances
curl http://localhost:5000/api/balances
```

### ✅ Discord OAuth Flow

1. Click **"Login with Discord"** on the frontend
2. You should see the Discord authorization screen
3. After authorization, you should see your profile

---

## Common Issues

### Bot Won't Start

```bash
# View error details
pm2 logs backend --err

# Check common reasons:
# 1. Invalid token format
# 2. Bot not invited to server
# 3. Missing Intents (check Discord Developer Portal)
```

### Port Already in Use

```bash
# Check what's using port 5000
netstat -tulpn | grep 5000

# Or kill it (not recommended in testing)
# lsof -ti:5000 | xargs kill -9
```

### Database Connection Error

```bash
# Verify MariaDB is running
# Docker: docker-compose up -d
# Or check if service is running

# Try manual connection
mysql -h 127.0.0.1 -u eternaldkp -p eternaldkp
```

### "Cannot find module" errors

```bash
# Rebuild packages
npm run build --workspaces

# Or reinstall
rm -rf node_modules
npm install
npm run build --workspaces
```

---

## Restart / Reload

```bash
# Restart the backend (may drop connections)
pm2 restart backend

# Graceful reload (waits for connections to finish)
pm2 reload backend

# Restart everything
pm2 restart all
```

---

## Stop Testing

```bash
# Stop all apps (keep in PM2)
pm2 stop all

# Remove from PM2 (clean up)
pm2 delete all

# View saved ecosystem processes
pm2 list
```

---

## Environment Variables (Alternative to config.ini)

If you prefer environment variables over config.ini:

```bash
export NODE_ENV=development
export PORT=5000
export DB_HOST=127.0.0.1
export DB_PORT=3306
export DB_USER=eternaldkp
export DB_PASSWORD=changeme
export DB_NAME=eternaldkp
export DISCORD_CLIENT_ID=your-id
export DISCORD_CLIENT_SECRET=your-secret
export DISCORD_BOT_TOKEN=your-token
export DISCORD_SERVER_ID=your-server-id
export DISCORD_ADMIN_ROLE_ID=your-role-id

pm2 start ecosystem.config.js
```

---

## Next Steps

After confirming everything works:

1. ✅ Create test users via OAuth
2. ✅ Verify Discord role verification works
3. ✅ Test API endpoints with authentication
4. ✅ Check logs for any warnings
5. 📝 Document any issues in your testing notes
6. 🚀 Move configuration to staging/production when ready

---

## Related Documentation

- 📖 [README.md](./README.md) - Full setup instructions
- 📖 [docs/PM2_GUIDE.md](./docs/PM2_GUIDE.md) - Detailed PM2 reference
- 📖 [docs/DISCORD_AUTH_SETUP.md](./docs/DISCORD_AUTH_SETUP.md) - Discord OAuth details
- 🔗 [Discord Developer Portal](https://discord.com/developers/applications)

---

**Last Updated**: 2026-12-25  
**PM2 Version**: 5.x+  
**Node.js**: 24+ LTS recommended
