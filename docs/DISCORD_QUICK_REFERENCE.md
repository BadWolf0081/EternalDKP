# Discord OAuth2 Quick Reference

## ❓ Do We Need a Bot Token?

**SHORT ANSWER:** YES - for guild/role verification

| Need | Purpose | Requires |
|------|---------|----------|
| OAuth2 Login | "Sign in with Discord" | Client ID + Secret |
| Server Check | "Is user in our server?" | Bot Token + Server ID |
| Admin Check | "Does user have admin role?" | Bot Token + Admin Role ID |

---

## 🔧 What You Need from Discord

1. **Client ID** - Public OAuth app ID
2. **Client Secret** - Private OAuth secret
3. **Bot Token** - Private bot token (keep secret!)
4. **Server ID** - Your Discord server's ID
5. **Admin Role ID** - Role ID for admins (optional)

---

## 📍 Where to Find Them

### In Discord Developer Portal

```
Discord Developer Portal
  ↓ Your App
    ↓ OAuth2
      ✓ Client ID → Copy here
      ✓ Client Secret → Copy here
    ↓ Bot
      ✓ TOKEN → Copy here (regenerate if leaked!)
```

### In Discord Server (Developer Mode On)

```
Discord App
  ↓ Right-click Server Name
    ✓ Copy Server ID
  ↓ Right-click Admin Role
    ✓ Copy Role ID
```

---

## ⚙️ Configuration

```ini
[discord]
client_id=1234567890123456789
client_secret=abcdef-1234-xyzabc
bot_token=MTk4NjIyNDgzNzU2MjM5NTI1.Clwa7A.You2UpToTheQuote
server_id=1234567890123456789
admin_role_id=9876543210987654321
```

---

## 🔄 OAuth2 Login Flow

```
User: "Sign in with Discord"
  ↓
Frontend: Redirect to Discord OAuth URL
  ↓
Discord: "Authorize EternalDKP?"
  ↓
User: Click Authorize
  ↓
Discord: Redirect back with authorization code
  ↓
Backend: Exchange code for access token (using Client Secret)
  ↓
Backend: Verify user is in server (using Bot Token)
  ↓
Backend: Check if user is admin (using Bot Token)
  ↓
Frontend: Prompt user to create profile
  ↓
✅ User Logged In
```

---

## 🔒 Key Security Points

- ✅ Client Secret **never** shown to frontend
- ✅ Bot Token **never** shown to frontend
- ✅ All Discord API calls happen on backend only
- ✅ Frontend never talks to Discord API directly
- ✅ State tokens prevent CSRF attacks
- ✅ Authorization code is single-use

---

## 📋 User Access Rules

```
User joins EternalDKP
  ↓
Is user in configured Discord server?
  ├─ YES → Can create account ✅
  └─ NO  → "Must join server" ❌
  
User is logged in
  ↓
Does user have admin role?
  ├─ YES → User is admin ⭐
  └─ NO  → User is member
  
User creates profile
  ↓
Main Character: "Mage1"
Alts: ["Mage2", "Mage3"]
  ↓
✅ Account Created
```

---

## 🚀 Setup Checklist

- [ ] Create Discord application
- [ ] Create bot in app
- [ ] Copy Client ID
- [ ] Copy Client Secret
- [ ] Copy Bot Token
- [ ] Add bot to your server
- [ ] Get Server ID
- [ ] Get Admin Role ID (optional)
- [ ] Edit config.ini
- [ ] Test auth flow

---

## 🧪 Test Auth Endpoint

```bash
curl -X POST http://localhost:5000/auth/discord/authorize \
  -H "Content-Type: application/json" \
  -d '{"redirectUri":"http://localhost:5173/auth/discord/callback"}'

# Response:
# {
#   "authUrl": "https://discord.com/oauth2/authorize?...",
#   "state": "random-token"
# }
```

---

**See:** [docs/DISCORD_AUTH_SETUP.md](../docs/DISCORD_AUTH_SETUP.md) for complete setup guide
