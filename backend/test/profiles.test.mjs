import assert from "node:assert/strict";
import test from "node:test";

// Writes rows, so point TEST_DATABASE_URL only at a disposable database.
const url = process.env.TEST_DATABASE_URL;

test("shared-pool character links and main-change approval", { skip: !url && "TEST_DATABASE_URL not set" }, async (t) => {
  process.env.DATABASE_URL = url;
  const { default: profiles, ProfileError } = await import("../dist/services/profiles.js");
  const { upgradeDatabase } = await import("../dist/services/schema.js");
  t.after(() => profiles.close());
  const version = await upgradeDatabase();
  assert.equal(await upgradeDatabase(), version);
  const run = Date.now().toString(36);
  const [user, other, main, alt, extra] = ["u", "o", "Main", "Alt", "Extra"].map((prefix) => prefix + run);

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
});
