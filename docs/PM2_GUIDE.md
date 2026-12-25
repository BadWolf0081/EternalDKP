# PM2 Process Manager Guide

This guide explains how to run EternalDKP with PM2 in production or on a dedicated server.

---

## Why PM2?

PM2 is a production-grade Node.js process manager that provides:

- ✅ **Auto-restart** - Automatically restarts crashed processes
- ✅ **Monitoring** - Real-time CPU and memory usage tracking
- ✅ **Log management** - Centralized logs for all applications
- ✅ **Zero-downtime reload** - Graceful restarts without dropped connections
- ✅ **Auto-startup** - Start applications on system reboot
- ✅ **Cluster mode** - Run multiple instances for scalability
- ✅ **Ecosystem config** - Manage multiple apps with one file

---

## Installation

### Install PM2 Globally

```bash
npm install -g pm2
```

### Verify Installation

```bash
pm2 -v
```

---

## Quick Start

### 1. Build Application

```bash
npm run build --workspaces
```

### 2. Start with PM2

```bash
pm2 start ecosystem.config.js
```

### 3. Verify Running

```bash
pm2 list
```

You should see:
```
┌────┬─────────────┬──────────┬────────┬────────────┐
│ id │ name        │ mode     │ ↺      │ status     │
├────┼─────────────┼──────────┼────────┼────────────┤
│ 0  │ backend     │ fork     │ 0      │ online     │
│ 1  │ frontend    │ fork     │ 0      │ online     │
└────┴─────────────┴──────────┴────────┴────────────┘
```

---

## Common Commands

### View Status

```bash
pm2 list                    # Show all running apps
pm2 info backend            # Detailed info about backend
pm2 show frontend           # Detailed info about frontend
```

### View Logs

```bash
pm2 logs                    # View all logs (real-time)
pm2 logs backend            # View backend logs only
pm2 logs frontend           # View frontend logs only
pm2 logs --lines 50         # Show last 50 lines
pm2 logs --err              # Show error logs only
```

Log files are also saved in `./logs/`:
- `logs/backend.log` - Backend output
- `logs/backend-error.log` - Backend errors
- `logs/frontend.log` - Frontend output
- `logs/frontend-error.log` - Frontend errors

### Start/Stop/Restart

```bash
pm2 start ecosystem.config.js           # Start all apps
pm2 restart ecosystem.config.js         # Restart all apps
pm2 restart backend                     # Restart only backend
pm2 restart frontend                    # Restart only frontend

pm2 stop ecosystem.config.js            # Stop all apps (keeps in PM2)
pm2 stop backend                        # Stop only backend

pm2 start backend                       # Start stopped app
```

### Reload (Zero-Downtime)

```bash
pm2 reload ecosystem.config.js          # Gracefully reload all
pm2 reload backend                      # Gracefully reload backend
```

Graceful reload waits for existing connections to finish before restarting.

### Monitor Resources

```bash
pm2 monit                               # Watch CPU/memory in real-time
```

Shows live dashboard with CPU %, memory, and process status.

### Delete from PM2

```bash
pm2 delete ecosystem.config.js          # Remove all apps from PM2
pm2 delete backend                      # Remove only backend
pm2 delete all                          # Remove all apps
```

---

## Auto-Start on System Reboot

To automatically start EternalDKP when the server boots:

```bash
# 1. Generate startup script
pm2 startup

# 2. Save current PM2 process list
pm2 save

# 3. Verify it's saved
pm2 show-env
```

To disable auto-startup:

```bash
pm2 unstartup
```

---

## Configuration

The `ecosystem.config.js` file controls:

- **App names** - `backend`, `frontend`
- **Working directory** - Where npm scripts run
- **Environment variables** - Set `NODE_ENV=production`
- **Restart policy** - Max 10 restarts within 10s = crash detected
- **Memory limits** - Restart if exceeds 500MB (backend) or 300MB (frontend)
- **Log files** - Stored in `./logs/` directory
- **Graceful shutdown** - 5 second timeout before force kill

### Customization

Edit `ecosystem.config.js` to:

```javascript
// Change restart limit
max_restarts: 5,                    // Default: 10

// Change memory limit
max_memory_restart: "1G",           // Default: 500M for backend

// Add environment variables
env: {
  CUSTOM_VAR: "value",
  LOG_LEVEL: "debug",
}

// Change log location
out_file: "/var/log/eternaldkp/backend.log",
error_file: "/var/log/eternaldkp/backend-error.log",

// Enable cluster mode (multiple instances)
instances: 2,
exec_mode: "cluster",
```

Then reload:

```bash
pm2 restart ecosystem.config.js
```

---

## Troubleshooting

### App Won't Start

```bash
# View detailed error
pm2 logs backend --err

# Check if port is in use
netstat -tulpn | grep 5000

# Kill process on port 5000 (Unix/Linux)
lsof -ti:5000 | xargs kill -9
```

### App Keeps Crashing

```bash
# View restart history
pm2 info backend

# Check environment variables
pm2 show-env

# View full error logs
tail -f logs/backend-error.log

# Test manually without PM2
npm -w @eternaldkp/backend start
```

### High Memory Usage

```bash
# View current memory
pm2 monit

# Change memory limit in ecosystem.config.js
max_memory_restart: "1G",

# Reload
pm2 restart ecosystem.config.js
```

### Can't Connect to App

```bash
# Verify backend is running on 5000
curl http://localhost:5000/health

# Verify frontend is running on 4173
curl http://localhost:4173

# Check if processes are actually running
ps aux | grep node
```

---

## Production Deployment

### On a VPS/Dedicated Server

```bash
# 1. SSH into server
ssh user@your-server.com

# 2. Clone repository
git clone https://github.com/BadWolf0081/EternalDKP.git
cd EternalDKP

# 3. Install dependencies
npm install

# 4. Create config file with production credentials
cp config.ini.example config.ini
nano config.ini  # Edit with real database credentials

# 5. Build application
npm run build --workspaces

# 6. Create logs directory
mkdir -p logs

# 7. Start with PM2
pm2 start ecosystem.config.js

# 8. Enable auto-restart
pm2 startup
pm2 save

# 9. Verify
pm2 list
pm2 logs
```

### Update Production

```bash
# 1. Pull latest code
git pull origin main

# 2. Install any new dependencies
npm install

# 3. Rebuild
npm run build --workspaces

# 4. Reload (zero-downtime)
pm2 reload ecosystem.config.js

# 5. Verify
pm2 logs
```

---

## Security Notes

- ✅ Always use `config.ini` with real passwords (never commit)
- ✅ Run as non-root user (create dedicated `eternaldkp` user)
- ✅ Use firewall rules to restrict access (only expose ports 80/443 via reverse proxy)
- ✅ Rotate `config.ini` on credential changes
- ✅ Monitor `pm2 logs` for security warnings
- ✅ Enable SSL/TLS with nginx reverse proxy
- ✅ Regularly update dependencies

---

## Examples

### View Last 100 Lines of Logs

```bash
pm2 logs backend --lines 100
```

### Save Logs to File

```bash
pm2 logs backend > backend-dump.log 2>&1
```

### Monitor Specific App

```bash
pm2 monit backend    # Monitor backend only
```

### Restart with New Config

```bash
# Edit ecosystem.config.js
nano ecosystem.config.js

# Apply changes
pm2 start ecosystem.config.js --only backend
```

### Run in Cluster Mode (Multi-Core)

Edit `ecosystem.config.js`:

```javascript
{
  name: "backend",
  instances: 4,              // Number of cores
  exec_mode: "cluster",      // Enable clustering
  // ... rest of config
}
```

Then:

```bash
pm2 start ecosystem.config.js
```

Backend will now run on 4 worker processes load-balanced together.

---

## Related Documentation

- [PM2 Official Docs](https://pm2.keymetrics.io/)
- [Node.js Best Practices](https://nodejs.org/en/docs/guides/nodejs-docker-webapp/)
- [Production Server Setup Guide](https://docs.google.com/document/d/1...)

---

**PM2 Version**: 5.x+  
**Node.js**: 24+ LTS recommended  
**Last Updated**: 2026-12-25
