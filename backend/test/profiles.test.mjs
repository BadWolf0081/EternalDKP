import assert from "node:assert/strict";
import test from "node:test";

// Writes rows, so point TEST_DATABASE_URL only at a disposable database.
const url = process.env.TEST_DATABASE_URL;

test("shared-pool character links and main-change approval", { skip: !url && "TEST_DATABASE_URL not set" }, async (t) => {
  process.env.DATABASE_URL = url;
  const { default: profiles, ProfileError, db } = await import("../dist/services/profiles.js");
  const { upgradeDatabase } = await import("../dist/services/schema.js");
  const { default: sessions } = await import("../dist/services/sessions.js");
  t.after(() => profiles.close());
  const version = await upgradeDatabase();
  assert.equal(await upgradeDatabase(), version);
  const run = Date.now().toString(36);
  const [user, other, main, alt, extra] = ["u", "o", "Main", "Alt", "Extra"].map((prefix) => prefix + run);

  const account = { discordId: user, username: "name", displayName: "User", avatar: null };
  const token = await sessions.login(account);
  assert.deepEqual(await sessions.find(token), account);
  assert.equal(await sessions.find("unknown"), null);
  const linked = () => db.discordUser.findUnique({
    where: { discordId: user }, select: { username: true, mainCharacter: true, alts: true },
  });
  assert.deepEqual(await linked(), { username: "name", mainCharacter: null, alts: null });

  await profiles.save(user, main, [alt, alt.toUpperCase()]);
  assert.deepEqual(await profiles.get(user), { mainCharacter: main, alts: [alt.toUpperCase()], pendingMain: null });
  await profiles.save(user, main, [alt, extra]);

  await assert.rejects(profiles.save(user, alt, [main]), /admin approval/);
  await assert.rejects(profiles.save(other, alt.toLowerCase(), []), /another member/);
  await assert.rejects(profiles.requestMainChange(user, "User", "Stranger"), /linked alts/);

  await profiles.requestMainChange(user, "User", alt);
  await assert.rejects(profiles.requestMainChange(user, "User", extra), /already have a request/);
  const pending = async () => (await profiles.listPending()).filter((r) => r.fromMain === main);
  const [first] = await pending();
  await profiles.decide(first.id, "admin", false);
  assert.equal((await profiles.get(user)).mainCharacter, main);
  await assert.rejects(profiles.decide(first.id, "admin", true), ProfileError);

  await profiles.requestMainChange(user, "User", alt);
  const [second] = await pending();
  const results = await Promise.allSettled([
    profiles.decide(second.id, "admin", true),
    profiles.decide(second.id, "admin", true),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.deepEqual(await profiles.get(user), { mainCharacter: alt, alts: [extra, main], pendingMain: null });

  await profiles.requestMainChange(user, "User", extra);
  await profiles.save(user, alt, [main]);
  assert.equal((await profiles.get(user)).pendingMain, null);
  assert.deepEqual(await linked(), { username: "name", mainCharacter: alt, alts: main });

  await sessions.end(token);
  assert.equal(await sessions.find(token), null);
  // Logging in again keeps the character links on the account row.
  await sessions.login({ ...account, username: "renamed" });
  assert.deepEqual(await linked(), { username: "renamed", mainCharacter: alt, alts: main });

  await assert.rejects(profiles.unlink(user, "Stranger", "admin"), /not linked/);
  await profiles.requestMainChange(user, "User", main);
  await profiles.unlink(user, main.toUpperCase(), "admin");
  assert.deepEqual(await profiles.get(user), { mainCharacter: alt, alts: [], pendingMain: null });
  await profiles.save(other, main, []);

  await profiles.unlink(user, alt, "admin");
  assert.equal((await profiles.get(user)).mainCharacter, null);
  assert.deepEqual(await linked(), { username: "renamed", mainCharacter: null, alts: null });
  assert.ok((await profiles.listLinked()).every((member) => member.discordId !== user));
  assert.equal(await db.characterUnlink.count({ where: { discordId: user, unlinkedBy: "admin" } }), 2);
  await profiles.save(user, extra, []);
  assert.equal((await profiles.get(user)).mainCharacter, extra);

});
