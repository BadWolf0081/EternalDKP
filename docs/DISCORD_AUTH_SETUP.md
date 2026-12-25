# Discord OAuth test setup

This is a test-only login. Sessions and profiles exist only in backend memory and
are lost on restart; guild-scoped authorization and persistent identity are not
implemented. The existing dashboard uses mock data. Do not use this as a
production access-control system.

## Configure Discord

In the Discord Developer Portal, open your application, then **OAuth2** and add
the exact redirect URL for the browser-facing origin. For the PM2 preview at
`http://192.168.3.121:4173`, use:

```text
http://192.168.3.121:4173/auth/discord/callback
```

Save the URL. If Discord rejects a non-loopback HTTP redirect, use a properly
configured HTTPS origin for LAN testing, or test on the server itself using
`http://localhost:4173/auth/discord/callback`. Register and configure the same
origin in either case. HTTP traffic, including authorization codes and session
cookies, is exposed to the network; use HTTP only for isolated testing.

## Configure and run

Copy `config.ini.example` to `config.ini` if needed. Set these values without
sharing or committing the secrets:

```ini
[discord]
client_id=YOUR_APPLICATION_ID
client_secret=YOUR_APPLICATION_SECRET
bot_token=YOUR_BOT_TOKEN
server_id=YOUR_DISCORD_SERVER_ID

[server]
app_origin=http://192.168.3.121:4173
```

`APP_ORIGIN` overrides `app_origin`; it must match the browser URL exactly,
including scheme and port, without a trailing slash. `DISCORD_CLIENT_ID`,
`DISCORD_CLIENT_SECRET`, `DISCORD_BOT_TOKEN`, and `DISCORD_SERVER_ID` also
override their respective settings. The bot token is for the optional bot;
login verifies server membership using the OAuth `guilds` scope.

From the repository root, install dependencies, build, and start or restart the
included PM2 processes:

```bash
npm install
npm run build
mkdir -p logs
pm2 start ecosystem.config.js
# If already started instead:
# pm2 restart ecosystem.config.js --update-env
```

Open the configured origin and select **Sign in with Discord**. Discord sends
the browser to `/auth/discord/callback`; the preview server proxies `/auth` and
`/api` to the backend at `127.0.0.1:5000`. The backend validates a short-lived,
one-use state bound to the browser, exchanges the code, checks the configured
Discord server, and sets an HttpOnly session cookie.

For Vite development, set `app_origin=http://localhost:5173` and register
`http://localhost:5173/auth/discord/callback` instead. Keep the frontend and
backend on the same host for the included Vite proxy. A backend port other than
5000 requires setting `BACKEND_PROXY_TARGET` for the frontend process, for
example `http://127.0.0.1:5001`.

## Troubleshooting

- **Invalid redirect URI:** the portal URL must exactly match `app_origin` plus
  `/auth/discord/callback`, including the port and scheme.
- **Configured APP_ORIGIN error:** open the application using that exact origin,
  not `localhost` or another IP.
- **Not a member:** the Discord account must belong to `server_id`.
- **Sign-in failed:** check `pm2 logs backend --err` and verify the client ID,
  secret, server ID and Discord connectivity. Do not share secrets or log output
  containing sensitive data.
- **Login disappears after restart:** this is expected while sessions and
  profiles are in memory.

Database migrations are not needed for this test. Before real deployment,
implement persistent sessions and authorization, configure HTTPS and a real
reverse proxy, and complete the security review.

Run the mock-provider and preview-proxy checks with:

```bash
npm run build
node --test backend/test/auth.test.mjs frontend/test/proxy.test.mjs
```
