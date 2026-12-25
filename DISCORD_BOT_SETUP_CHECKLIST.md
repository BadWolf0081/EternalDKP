# Discord Bot + PM2 Setup Checklist

Quick reference for getting the bot running in testing.

---

## ✅ Step 1: Get Discord Credentials

Go to [Discord Developer Portal](https://discord.com/developers/applications):

- [ ] Create new application (name: "EternalDKP Testing")
- [ ] In "Bot" section, add bot
- [ ] Copy **Bot Token** → paste in `config.ini` as `bot_token=`
- [ ] Copy **Client ID** → paste in `config.ini` as `client_id=`
- [ ] Go to "OAuth2" → "General"
- [ ] Copy **Client Secret** → paste in `config.ini` as `client_secret=`
- [ ] Add the exact redirect URL matching `app_origin`, for example `http://192.168.3.121:4173/auth/discord/callback`
- [ ] Enable "Server Members Intent" (required for verification)
- [ ] Enable "Message Content Intent" (for future commands)
- [ ] Copy OAuth URL and add bot to your test Discord server

---

## ✅ Step 2: Get Server Details

In your Discord server:

- [ ] Right-click server name → "Copy Server ID" → paste as `server_id=`
- [ ] Right-click admin role → "Copy Role ID" → paste as `admin_role_id=`
  - (Need to enable Developer Mode: User Settings → Advanced → Developer Mode)

---

## ✅ Step 3: Create config.ini

```bash
cp config.ini.example config.ini
nano config.ini  # or use your editor
```

Fill in these sections:

```ini
[database]
host=127.0.0.1
port=3306
user=eternaldkp
password=changeme        # Match your MariaDB password
database=eternaldkp

[discord]
client_id=PASTE_YOUR_CLIENT_ID
client_secret=PASTE_YOUR_CLIENT_SECRET
bot_token=PASTE_YOUR_BOT_TOKEN
server_id=PASTE_YOUR_SERVER_ID
admin_role_id=PASTE_YOUR_ADMIN_ROLE_ID

[server]
env=development
port=5000
secret_key=dev-testing-secret
app_origin=http://192.168.3.121:4173

[logging]
level=debug
format=text
```

- [ ] Database credentials filled in
- [ ] Discord client_id filled in
- [ ] Discord client_secret filled in
- [ ] Discord bot_token filled in
- [ ] Discord server_id filled in
- [ ] Discord admin_role_id filled in

---

## ✅ Step 4: Build & Setup

```bash
# Install dependencies
npm install

# Build all packages
npm run build

# Create logs directory
mkdir -p logs
```

- [ ] `npm install` completed
- [ ] `npm run build` succeeded
- [ ] `logs/` directory created

Database setup is not yet implemented; login and profile data are kept in memory
for this test. HTTP on a LAN exposes login codes and cookies to the network.
Use only a trusted test network; HTTPS is required before real deployment.

---

## ✅ Step 5: Start with PM2

```bash
# Start all apps
pm2 start ecosystem.config.js

# Verify running
pm2 list
```

Expected output:
```
│ 0  │ backend     │ fork     │ 0      │ online     │
│ 1  │ frontend    │ fork     │ 0      │ online     │
```

- [ ] `pm2 start ecosystem.config.js` ran without errors
- [ ] `pm2 list` shows both "backend" and "frontend" as "online"

---

## ✅ Step 6: Verify Bot Connection

```bash
pm2 logs backend | head -30
```

Look for:
- [ ] ✅ `✅ Backend running on http://localhost:5000`
- [ ] ✅ `🤖 Discord Bot ready as: BotName#1234`
- [ ] ✅ `📊 Servers: 1`

If you see:
- ❌ `⚠️ Discord bot not configured` → Token not set (check config.ini)
- ❌ `Failed to start Discord Bot` → Invalid token (copy carefully, no spaces)
- ❌ No bot output at all → Check permissions/intents in Developer Portal

---

## ✅ Step 7: Test API Endpoints

```bash
# Backend health
curl http://localhost:5000/health

# API endpoints
curl http://localhost:5000/api/loots
curl http://localhost:5000/api/balances
```

- [ ] `/health` returns `{"status":"ok",...}`
- [ ] `/api/loots` returns mock loot data
- [ ] `/api/balances` returns mock balance data

---

## ✅ Step 8: Test Frontend & OAuth

```bash
# Open in browser
http://192.168.3.121:4173
```

- [ ] Login page loads
- [ ] "Login with Discord" button is visible
- [ ] Click button and authorize in Discord
- [ ] Should redirect back to profile page

---

## ✅ All Done!

Your testing setup is complete when all items are checked. The bot is now:
- ✅ Running with the backend
- ✅ Connected to your test Discord server
- ✅ Ready for Discord OAuth testing

---

## Troubleshooting

If something fails:

| Issue | Solution |
|-------|----------|
| Bot won't start | Check `pm2 logs backend --err` for token errors |
| "Cannot find module" | Run `npm run build --workspaces` again |
| Port 5000 in use | Change `PORT` in config.ini or kill other process |
| Discord connection fails | Verify bot is in server + intents enabled |
| No logs output | Run `pm2 logs backend` (might take 5 seconds) |

---

## Useful Commands

```bash
# View all logs
pm2 logs

# View only backend logs
pm2 logs backend

# View only errors
pm2 logs backend --err

# Monitor CPU/memory
pm2 monit

# Restart backend
pm2 restart backend

# Stop everything
pm2 stop all

# Remove from PM2
pm2 delete all
```

---

## Common Pitfalls

1. **Spaces in token** → Copy-paste carefully from Developer Portal
2. **Wrong role ID** → Make sure it's the **Role** ID, not user ID
3. **Bot not in server** → Use the OAuth URL from Developer Portal
4. **Database not running** → Start MariaDB/Docker first
5. **Environment variables override config.ini** → If you set env vars, they take precedence
6. **Port already in use** → Check what's on 5000: `netstat -tulpn | grep 5000`

---

## Next Steps After Testing

1. ✅ Verify bot connects and logs correctly
2. ✅ Test Discord OAuth flow end-to-end
3. ✅ Check database populated correctly
4. 📝 Document any issues found
5. 🚀 Deploy to staging with same process
6. 🔄 Set up auto-startup: `pm2 startup && pm2 save`

---

**Reference**: See [TESTING_GUIDE.md](./TESTING_GUIDE.md) and [DISCORD_BOT_PM2_FAQ.md](./DISCORD_BOT_PM2_FAQ.md) for details.

**Last Updated**: 2026-12-25
