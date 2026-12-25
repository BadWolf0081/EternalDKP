# Discord Bot + PM2 FAQ

## Quick Answer: Does the Discord Bot Need a Separate PM2 Service?

**No.** The Discord bot is **already built into the backend** and doesn't need a separate PM2 service.

---

## How It Works

### Current Architecture

```
ONE PM2 Service (backend)
│
├─ Starts Express server on :5000
├─ Loads configuration
└─ If DISCORD_BOT_TOKEN is set:
   └─ Automatically starts Discord bot
      ├─ Connects to Discord
      ├─ Verifies guild membership
      └─ Logs ready status
```

### Code Flow

1. **Backend starts** (`backend/src/index.ts`, line 148-166):
   ```typescript
   app.listen(PORT, async () => {
     config.logConfig();
     console.log(`✅ Backend running on http://localhost:${PORT}`);
     
     // Start Discord bot if configured
     if (cfg.discord.botToken) {
       try {
         await bot.start();
         console.log(`🤖 Discord Bot started\n`);
       } catch (error) {
         console.error("❌ Failed to start Discord Bot:", error);
         console.log("   The bot is optional. Auth will still work.\n");
       }
     } else {
       console.log("⚠️  Discord bot not configured (DISCORD_BOT_TOKEN missing)\n");
     }
   });
   ```

2. **Bot service** (`backend/src/services/bot.ts`):
   - Creates a Discord.js client
   - Sets up event handlers
   - Logs in with the token
   - **Gracefully handles connection failures** without crashing the backend

3. **PM2 manages only one process**:
   - If backend crashes, PM2 restarts it
   - Bot comes back up automatically
   - No additional PM2 app needed

---

## Why Not Separate?

### ✅ **Benefits of Current Design**

| Benefit | Explanation |
|---------|-------------|
| **Simpler setup** | One `pm2 start` command, not two |
| **Shared config** | Both use same `config.ini` or env vars |
| **Automatic restart** | If bot fails, entire backend restarts (which is good for consistency) |
| **Lower memory** | One Node process instead of two |
| **Easy development** | `npm run dev` starts everything together |
| **Fault isolation** | Bot errors don't affect auth/API endpoints |

### ⚠️ **When You Might Split (Future)**

If you need:
- Independent bot restart without restarting backend
- Multiple bot instances for different shards
- Different scaling strategies for API vs bot

Then create a separate `services/bot-standalone.ts` and add it to `ecosystem.config.js`.

---

## Configuration: What You Need to Set

For the bot to start, PM2 and config need these values:

### Environment Variables

```bash
export DISCORD_BOT_TOKEN=your_bot_token
export DISCORD_CLIENT_ID=your_client_id
export DISCORD_CLIENT_SECRET=your_client_secret
export DISCORD_SERVER_ID=your_server_id
export DISCORD_ADMIN_ROLE_ID=your_admin_role_id
```

### OR config.ini

```ini
[discord]
bot_token=your_bot_token
client_id=your_client_id
client_secret=your_client_secret
server_id=your_server_id
admin_role_id=your_admin_role_id
```

### Priority (what gets used)

1. **Environment variables** (highest)
2. **config.ini** (middle)
3. **Defaults/undefined** (lowest - bot won't start)

---

## Running with PM2

```bash
# Build
npm run build --workspaces

# Start (PM2 reads ecosystem.config.js)
pm2 start ecosystem.config.js

# Verify backend + bot are running
pm2 logs backend
```

Expected log output:
```
✅ Backend running on http://localhost:5000
🤖 Discord Bot ready as: BotName#1234
📊 Servers: 1
```

---

## Testing the Bot

### Check if Bot is Running

```bash
pm2 logs backend | grep -i discord
```

Should show:
- ✅ "Discord Bot ready" = connected
- ⚠️ "Discord bot not configured" = missing DISCORD_BOT_TOKEN
- ❌ "Failed to start Discord Bot" = invalid token or permission error

### Manual Test

```bash
# Health check API
curl http://localhost:5000/health

# Try Discord OAuth login
# Open: http://localhost:5173
# Click "Login with Discord"
```

### Bot Functionality

Right now, the bot:
- ✅ Verifies guild membership during OAuth
- ✅ Checks admin roles for permission levels
- ✅ Logs ready status and server count

Future extensions (not in v1):
- Raid commands
- DKP lookups
- Loot notifications

---

## Troubleshooting

### Bot Isn't Connecting

```bash
# 1. Check if token is set
pm2 logs backend | grep -i "not configured"

# 2. Check for connection errors
pm2 logs backend --err

# 3. Verify token is valid (copy-paste carefully, no extra spaces)

# 4. Verify bot is in your server
# - Discord Developer Portal
# - Your Server
# - Integrations → Bots
# - Should list your bot
```

### Backend Keeps Restarting

```bash
# Check error logs
pm2 logs backend --err

# Common causes:
# 1. Invalid Discord token (bot fails, backend crashes)
# 2. Database connection error
# 3. Port already in use

# Fix and restart
pm2 restart backend
```

### Bot Works Locally, Not on Server

```bash
# Common causes:
# 1. Environment variables not set on server
#    Solution: Set in .env or systemd service
#
# 2. Bot not invited to server on staging
#    Solution: Use new OAuth URL for staging bot
#
# 3. Firewall blocking Discord connection
#    Solution: Check outbound HTTPS (port 443)
```

---

## PM2 Commands Cheat Sheet

```bash
# Start
pm2 start ecosystem.config.js

# View status
pm2 list
pm2 info backend

# View logs
pm2 logs backend
pm2 logs backend --err
pm2 logs backend --lines 100

# Restart
pm2 restart backend
pm2 reload backend              # graceful

# Stop
pm2 stop backend
pm2 stop all

# Remove
pm2 delete backend
pm2 delete all

# Monitor
pm2 monit

# Save for reboot
pm2 startup
pm2 save
```

---

## ecosystem.config.js Details

The current setup:

```javascript
{
  name: "backend",           // PM2 app name
  cwd: "./backend",          // Working directory
  script: "npm",             // Run npm...
  args: "start",             // ...npm start
  
  instances: 1,              // Single instance
  exec_mode: "fork",         // Fork mode (not cluster)
  
  env: {
    NODE_ENV: "production",
    PORT: 5000,
  },
  
  autorestart: true,         // Restart if crashes
  max_restarts: 10,          // But not more than 10 times
  min_uptime: "10s",         // Within 10s = crash detected
  max_memory_restart: "500M", // Restart if uses >500MB RAM
  
  out_file: "./logs/backend.log",         // stdout
  error_file: "./logs/backend-error.log", // stderr
  kill_timeout: 5000,        // 5s graceful shutdown
}
```

---

## Summary

| Question | Answer |
|----------|--------|
| **Does bot need separate PM2 service?** | No, it's built into backend |
| **How many PM2 apps do I need?** | 2: `backend` (with bot) and `frontend` |
| **What if bot fails?** | Backend restarts; bot reconnects automatically |
| **How do I configure the bot?** | Set `DISCORD_BOT_TOKEN` in config.ini or env var |
| **Can I run bot without backend?** | Yes, but requires separate code (future feature) |
| **Does bot affect API performance?** | No, bot runs in separate event loop |

---

## Related Docs

- 📖 [TESTING_GUIDE.md](./TESTING_GUIDE.md) - Full testing setup
- 📖 [docs/PM2_GUIDE.md](./docs/PM2_GUIDE.md) - Detailed PM2 reference
- 📖 [docs/DISCORD_AUTH_SETUP.md](./docs/DISCORD_AUTH_SETUP.md) - Discord OAuth setup
- 🔗 [discord.js Documentation](https://discordjs.guide/)

---

**Last Updated**: 2026-12-25
