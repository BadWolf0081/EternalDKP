# Quick Reference: Running EternalDKP

## Development (Local)

```bash
npm run dev --workspaces
```

Backend: http://localhost:5000  
Frontend: http://localhost:5173  
**Network**: http://<your-ip>:5173

---

## Production (PM2)

### First Time Setup

```bash
npm install -g pm2
npm run build --workspaces
mkdir -p logs
pm2 start ecosystem.config.js
pm2 startup
pm2 save
```

### Common Commands

| Command | Purpose |
|---------|---------|
| `pm2 list` | Show all running apps |
| `pm2 logs` | View real-time logs |
| `pm2 logs backend` | View backend logs only |
| `pm2 monit` | Monitor CPU/memory |
| `pm2 restart all` | Restart all apps |
| `pm2 reload all` | Graceful reload |
| `pm2 stop all` | Stop all apps |
| `pm2 delete all` | Remove from PM2 |

Backend: http://localhost:5000  
Frontend: http://localhost:4173  
**Network**: http://<your-ip>:4173

---

## Configuration

### Local Development

```bash
cp config.ini.example config.ini
nano config.ini  # Edit with real database credentials
```

### Docker

```bash
docker-compose up -d           # Start MariaDB
npm -w @eternaldkp/backend run db:push
npm run dev --workspaces
```

---

## Database

```bash
# Create tables
npm -w @eternaldkp/backend run db:push

# Seed test data
npm -w @eternaldkp/backend run db:seed

# Open database GUI
npm -w @eternaldkp/backend run db:studio
```

---

## Troubleshooting

```bash
# Backend won't start?
pm2 logs backend --err

# Check if port 5000 is in use
netstat -tulpn | grep 5000

# Full PM2 info
pm2 info backend
```

---

For detailed guides, see:
- 📖 [README.md](../README.md) - Setup instructions
- 📖 [docs/PM2_GUIDE.md](PM2_GUIDE.md) - PM2 detailed guide
- 📖 [STATUS.md](../STATUS.md) - Development progress
