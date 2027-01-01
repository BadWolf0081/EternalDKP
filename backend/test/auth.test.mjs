import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import cookieParser from "cookie-parser";
import { mkdtemp, writeFile, unlink, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const app = express();
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = `http://127.0.0.1:${server.address().port}`;
process.env.APP_ORIGIN = origin;
process.env.DISCORD_CLIENT_ID = "test-client";
process.env.DISCORD_SERVER_ID = "test-server";
const temporaryDirectory = await mkdtemp(join(tmpdir(), "eternaldkp-test-"));
const snapshotPath = join(temporaryDirectory, "snapshot.txt");
await writeFile(snapshotPath, "1\nExampleMage\t12.34\t75% (3/4)\n");
process.env.STANDINGS_SNAPSHOT_PATH = snapshotPath;
const { default: router } = await import("../dist/routes/auth.js");
const { default: adminRouter } = await import("../dist/routes/admin.js");
const { default: standingsRouter } = await import("../dist/routes/standings.js");
const { default: historyRouter } = await import("../dist/routes/history.js");
const { default: discord } = await import("../dist/services/discord.js");
const { default: config } = await import("../dist/config.js");
const { default: profiles, db } = await import("../dist/services/profiles.js");
const { default: sessions } = await import("../dist/services/sessions.js");

// Never read whatever database config.ini points at.
db.standingsCharacter.findMany = async () => [];
db.rosterCharacter.findFirst = async () => null;
let levels = [];
db.rankRole.findMany = async () => levels;
discord.getGuildMember = async () => ({ roles: ["officer-role"] });
const active = new Map();
sessions.login = async (user) => { active.set("test-session", user); return "test-session"; };
sessions.find = async (token) => active.get(token) ?? null;
sessions.end = async (token) => { active.delete(token); };

let saved = null;
profiles.get = async () => ({ mainCharacter: saved?.main ?? null, alts: saved?.alts ?? [], pendingMain: null });
profiles.save = async (_userId, main, alts) => { saved = { main, alts }; };
profiles.listPending = async () => [];
config.get().discord.adminRoleId = "admin-role";
let admin = false;
discord.hasAdminRole = async () => admin;
app.use(express.json(), cookieParser());
app.use("/auth", router);
app.use("/auth/admin", adminRouter);
app.use("/api/standings", standingsRouter);
app.use("/api/history", historyRouter);

discord.exchangeCodeForToken = async (code, redirectUri) => {
  assert.equal(code, "test-code");
  assert.equal(redirectUri, `${origin}/auth/discord/callback`);
  return { access_token: "test-token" };
};
discord.getCurrentUser = async () => ({
  id: "test-user",
  username: "test",
  global_name: null,
  avatar: null,
  email: "test@example.invalid",
});
discord.isUserInAllowedServer = async () => true;

const request = (path, options = {}) =>
  fetch(`${origin}${path}`, { redirect: "manual", ...options });

async function start() {
  const response = await request("/auth/discord/start");
  assert.equal(response.status, 302);
  const authorization = new URL(response.headers.get("location"));
  assert.equal(authorization.searchParams.get("redirect_uri"), `${origin}/auth/discord/callback`);
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith("oauthBrowser="));
  assert.match(cookie, /HttpOnly/i);
  return {
    state: authorization.searchParams.get("state"),
    cookie: cookie.split(";")[0],
  };
}

function callback(state, cookie, extra = "code=test-code") {
  return request(`/auth/discord/callback?${extra}&state=${encodeURIComponent(state)}`, {
    headers: cookie ? { cookie } : {},
  });
}

test("Discord login validates state, creates a session, and protects profile mutations", async (t) => {
  await t.test("rejects missing and mismatched browser state and replay", async () => {
    const first = await start();
    const missing = await callback(first.state, null);
    assert.match(missing.headers.get("location"), /auth_error=invalid_state/);
    const replay = await callback(first.state, first.cookie);
    assert.match(replay.headers.get("location"), /auth_error=invalid_state/);

    const second = await start();
    const mismatch = await callback(second.state, "oauthBrowser=wrong");
    assert.match(mismatch.headers.get("location"), /auth_error=invalid_state/);
  });

  await t.test("rejects expired state", async () => {
    const attempt = await start();
    const now = Date.now;
    try {
      Date.now = () => now() + 11 * 60 * 1000;
      const expired = await callback(attempt.state, attempt.cookie);
      assert.match(expired.headers.get("location"), /auth_error=invalid_state/);
    } finally {
      Date.now = now;
    }
  });

  await t.test("handles cancellation and denied membership", async () => {
    const cancelled = await start();
    const denial = await callback(cancelled.state, cancelled.cookie, "error=access_denied");
    assert.match(denial.headers.get("location"), /auth_error=denied/);

    discord.isUserInAllowedServer = async () => false;
    const attempt = await start();
    const nonmember = await callback(attempt.state, attempt.cookie);
    assert.match(nonmember.headers.get("location"), /auth_error=not_member/);
    discord.isUserInAllowedServer = async () => true;
  });

  await t.test("authenticates, saves a profile, and logs out", async () => {
    const standings = await request("/api/standings");
    assert.equal(standings.status, 200);
    const visitor = (await standings.json()).members;
    assert.deepEqual(visitor.map((member) => member.name), ["ExampleMage"]);
    assert.deepEqual(Object.keys(visitor[0]), ["id", "name", "dkp"]);
    for (const path of ["raids", "items", "events", "characters/ExampleMage", "item/icon?name=x"]) {
      assert.equal((await request(`/api/history/${path}`)).status, 401);
    }
    config.get().standings.snapshotPath = join(temporaryDirectory, "missing.tsv");
    assert.equal((await request("/api/standings")).status, 503);
    config.get().standings.snapshotPath = snapshotPath;
    const attempt = await start();
    const response = await callback(attempt.state, attempt.cookie);
    assert.equal(response.headers.get("location"), `${origin}/`);
    const session = response.headers.getSetCookie().find((value) => value.startsWith("sessionId="));
    assert.match(session, /HttpOnly/i);
    const cookie = session.split(";")[0];
    const me = await request("/auth/me", { headers: { cookie } });
    assert.equal((await me.json()).discordId, "test-user");

    const body = JSON.stringify({ mainCharacter: "Test", alts: [] });
    const headers = { cookie, "content-type": "application/json" };
    const rejected = await request("/auth/profile", {
      method: "POST", headers: { ...headers, origin: "http://untrusted.invalid" }, body,
    });
    assert.equal(rejected.status, 403);
    const accepted = await request("/auth/profile", {
      method: "POST", headers: { ...headers, origin }, body,
    });
    assert.equal(accepted.status, 200);
    assert.equal((await accepted.json()).user.profileComplete, true);

    assert.equal((await request("/auth/admin/main-changes", { headers: { cookie } })).status, 403);
    const denied = await request("/auth/admin/main-changes/any", {
      method: "POST", headers: { ...headers, origin }, body: JSON.stringify({ approve: true }),
    });
    assert.equal(denied.status, 403);
    const unlink = { method: "POST", headers: { ...headers, origin }, body: JSON.stringify({ discordId: "x", name: "y" }) };
    assert.equal((await request("/auth/admin/unlink", unlink)).status, 403);
    assert.equal((await request("/auth/admin/members", { headers: { cookie } })).status, 403);
    assert.equal((await request("/auth/admin/characters", { headers: { cookie } })).status, 403);
    assert.equal((await request("/auth/admin/raids", { method: "POST", headers: { ...headers, origin }, body: "{}" })).status, 403);
    // A delegated officer gets only what was granted, and never the permissions page.
    levels = [{ level: "officer", rankName: "Officer", roleId: "officer-role", permissions: '["characters"]' }];
    assert.equal((await request("/auth/admin/main-changes", { headers: { cookie } })).status, 200);
    assert.equal((await request("/auth/admin/raids", { method: "POST", headers: { ...headers, origin }, body: "{}" })).status, 403);
    assert.equal((await request("/auth/admin/permissions", { headers: { cookie } })).status, 403);
    levels = [];
    admin = true;
    assert.equal((await request("/auth/admin/main-changes", { headers: { cookie } })).status, 200);

    const logout = await request("/auth/logout", {
      method: "POST", headers: { cookie, origin },
    });
    assert.equal(logout.status, 200);
    assert.equal((await request("/auth/me", { headers: { cookie } })).status, 401);
  });
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await unlink(snapshotPath);
  await rmdir(temporaryDirectory);
});
