# Discord OAuth2 and Authentication Setup

This guide explains how to set up Discord authentication for EternalDKP.

---

## 📋 Overview

**Discord Authentication Flow:**
1. User clicks "Sign in with Discord"
2. Redirected to Discord authorization page
3. User authorizes the app to read their profile and server membership
4. EternalDKP exchanges authorization code for access token
5. Backend verifies user is in the configured server
6. User is prompted to create profile (main character + alts)
7. User is logged in and can access the app

**Access Control:**
- ✅ **Server Membership** - Only users on the configured server can sign up
- ✅ **Admin Roles** - Users with the admin role get admin access
- ✅ **Guild Scoping** - Each guild has independent rosters and DKP

---

## 🔧 Prerequisites

You'll need:
1. **Discord Server** - The server where your guild members are
2. **Discord Developer Application** - Your app credentials
3. **Bot Token** - To verify server membership and roles
4. **Server ID** - Your Discord server's ID
5. **Admin Role ID** - Role ID for admins

---

## 🚀 Step 1: Create Discord Application

1. Go to **[Discord Developer Portal](https://discord.com/developers/applications)**
2. Click "New Application"
3. Enter app name: `EternalDKP` (or your name)
4. Click "Create"
5. Go to "OAuth2" > "General"
6. Copy **Client ID** and **Client Secret**
7. Add Redirect URLs:
   - `http://localhost:3000/auth/discord/callback` (dev)
   - `http://localhost:5173/auth/discord/callback` (dev alt)
   - `https://yourdomain.com/auth/discord/callback` (production)

8. Go to "Bot" tab
9. Click "Add Bot"
10. Under "TOKEN", click "Copy"
11. This is your **Bot Token**

---

## 🚀 Step 2: Create Discord Bot in Your Server

1. In Developer Portal, go to "OAuth2" > "URL Generator"
2. Select scopes: `bot`
3. Select permissions:
   - `Read Messages/View Channels`
   - `Read Message History`
   - `Send Messages` (for future bot features)
4. Copy the generated URL
5. Open URL in browser
6. Select your server and authorize

The bot is now in your server.

---

## 🔑 Step 3: Get Your IDs

### Server ID (Guild ID)

1. Open Discord
2. Enable "Developer Mode" (User Settings > App Settings > Advanced > Developer Mode)
3. Right-click your server name
4. Click "Copy Server ID"
5. This is your **Server ID**

### Admin Role ID

1. Right-click the role you want to be admin
2. Click "Copy Role ID"
3. This is your **Admin Role ID**
4. Members with this role automatically become DKP admins

---

## ⚙️ Step 4: Configure EternalDKP

Edit `config.ini`:

```ini
[discord]
# From Developer Portal > OAuth2 > General
client_id=YOUR_CLIENT_ID_HERE
client_secret=YOUR_CLIENT_SECRET_HERE

# From Developer Portal > Bot > TOKEN
bot_token=YOUR_BOT_TOKEN_HERE

# Your Discord server ID
server_id=YOUR_SERVER_ID_HERE

# Admin role ID (optional, leave blank if no special admin role)
admin_role_id=YOUR_ADMIN_ROLE_ID_HERE
```

**Example:**
```ini
[discord]
client_id=1234567890123456789
client_secret=abcdef-1234567890-xyzabc
bot_token=MTk4NjIyNDgzNzU2MjM5NTI1.Clwa7A.You2UpToTheQuote
server_id=1234567890123456789
admin_role_id=9876543210987654321
```

---

## ✅ Verification

### Check Configuration

```bash
# Backend logs will show Discord configuration status
npm -w @eternaldkp/backend run dev

# Should see:
# ✅ Configuration Loaded
# ├── Discord: Configured
# └── ...
```

### Test OAuth Flow

1. Start the app:
   ```bash
   npm run dev --workspaces
   ```

2. Frontend at `http://localhost:5173`

3. Click "Sign in with Discord"

4. You should be:
   - Redirected to Discord authorization
   - Prompted to authorize EternalDKP
   - Redirected back to app
   - Prompted to create your profile

---

## 🎯 Authentication API Endpoints

### Get Authorization URL
```
POST /auth/discord/authorize
Content-Type: application/json

{
  "redirectUri": "http://localhost:5173/auth/discord/callback"
}

Response:
{
  "authUrl": "https://discord.com/oauth2/authorize?...",
  "state": "random-state-token"
}
```

### Handle OAuth Callback
```
POST /auth/discord/callback
Content-Type: application/json

{
  "code": "auth-code-from-discord",
  "redirectUri": "http://localhost:5173/auth/discord/callback"
}

Response:
{
  "success": true,
  "user": {
    "discordId": "user-discord-id",
    "displayName": "UserName",
    "email": "user@example.com",
    "avatar": "avatar-url",
    "verified": true
  },
  "accessToken": "oauth-access-token",
  "message": "Please complete your profile to continue"
}

Error (not in server):
{
  "error": "Not a member of allowed server",
  "message": "You must be a member of the allowed Discord server to sign up"
}
```

### Create/Update Profile
```
POST /auth/profile
Content-Type: application/json

{
  "mainCharacter": "CharacterName",
  "alts": ["AltName1", "AltName2"]
}

Response:
{
  "success": true,
  "message": "Profile saved",
  "profile": {
    "mainCharacter": "CharacterName",
    "alts": ["AltName1", "AltName2"]
  }
}
```

---

## 🔒 Security Notes

✅ **Implemented:**
- CSRF protection with state tokens
- OAuth2 authorization code flow (no token exposure)
- Server membership verification
- Role-based admin access
- Secure bot token storage

⚠️ **Best Practices:**
- **Never** commit Discord tokens or secrets to git
- Use `config.ini` for local dev (not committed)
- Use environment variables for production
- Rotate bot token if compromised: Developer Portal > Bot > Regenerate
- Keep bot token private

---

## 🚨 Troubleshooting

### "Not a member of allowed server"

**Problem:** User gets this error after authorizing
**Solution:**
1. User must join the Discord server first
2. User Discord account must have permission to read the server

### Bot not responding / permission errors

**Problem:** Bot can't verify roles
**Solution:**
1. Ensure bot is in the server
2. Ensure bot has "Read Members" permission
3. Ensure admin role is not higher than bot role in role hierarchy

### Invalid Client ID/Secret

**Problem:** "Discord token exchange failed"
**Solution:**
1. Copy from Developer Portal again (don't edit)
2. Verify no spaces before/after
3. Ensure config.ini has correct section names: `[discord]`

### CORS errors from Discord API

**Problem:** OAuth callback fails with CORS error
**Solution:**
1. This shouldn't happen (server-to-server API calls)
2. Check firewall/network doesn't block api.discord.com
3. Verify backend can reach Discord API: `curl https://discord.com/api/v10/ping`

---

## 📚 Discord API Documentation

- [Discord OAuth2](https://discord.com/developers/docs/topics/oauth2)
- [Guild Member Object](https://discord.com/developers/docs/resources/guild#guild-member-object)
- [User Object](https://discord.com/developers/docs/resources/user#user-object)

---

## 🔄 Environment Variables (Production)

For production, use environment variables instead of config.ini:

```bash
export DISCORD_CLIENT_ID=your-client-id
export DISCORD_CLIENT_SECRET=your-client-secret
export DISCORD_BOT_TOKEN=your-bot-token
export DISCORD_SERVER_ID=your-server-id
export DISCORD_ADMIN_ROLE_ID=your-admin-role-id
```

Or in `docker-compose.yml`:

```yaml
environment:
  DISCORD_CLIENT_ID: your-client-id
  DISCORD_CLIENT_SECRET: your-client-secret
  DISCORD_BOT_TOKEN: your-bot-token
  DISCORD_SERVER_ID: your-server-id
  DISCORD_ADMIN_ROLE_ID: your-admin-role-id
```

---

## ✅ Verification Checklist

Before going live:

- [ ] Discord application created
- [ ] Bot added to your server
- [ ] Client ID, Secret, Bot Token copied
- [ ] Server ID found and verified
- [ ] Admin role ID set (if applicable)
- [ ] config.ini updated with all values
- [ ] Backend builds without errors
- [ ] OAuth flow tested (authorize → callback)
- [ ] User can complete profile creation
- [ ] Admin users get admin role

---

**Last Updated:** 2026-12-25  
**Status:** Integration complete, ready for database connection
