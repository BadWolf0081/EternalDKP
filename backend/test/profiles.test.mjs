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

  await t.test("derives pooled DKP and attendance from imported history", async () => {
    const { historySql } = await import("../dist/services/historySql.js");
    const history = await import("../dist/services/history.js");
    const now = 1_800_000_000;
    const ago = (days) => String(now - days * 86_400);
    const member = (id, name, main) => ({
      member_id: id, member_name: name, member_main_id: main, member_status: "1", member_rank_id: "0", profiledata: "",
    });
    const raid = (id, event, days, value) =>
      ({ raid_id: id, event_id: event, raid_date: ago(days), raid_note: "It's\\here", raid_value: value });
    const { sql } = await historySql({
      members: [member("1", "Aaa", "1"), member("2", "Bbb", "1"), member("3", "Ccc", "3")],
      member_ranks: [],
      events: [{ event_id: "5", event_name: "Raid", event_value: "1" }, { event_id: "6", event_name: "Bonus", event_value: "1" }],
      multidkp2event: [{ multidkp2event_event_id: "6", multidkp2event_no_attendance: "1" }],
      raids: [raid("10", "5", 10, "0.1"), raid("11", "5", 40, "0.2"), raid("12", "6", 5, "1")],
      raid_attendees: [["10", "1"], ["10", "2"], ["11", "3"], ["12", "2"]]
        .map(([raid_id, member_id]) => ({ raid_id, member_id })),
      items: [{ item_id: "1", item_name: "100% Quill", member_id: "2", raid_id: "10", item_value: "0.05", item_date: ago(10) }],
      adjustments: [{
        adjustment_id: "1", member_id: "1", raid_id: "0", adjustment_value: "-1", adjustment_reason: "fix", adjustment_date: ago(1),
      }],
    });
    // The pool may use a different connection per statement, so leave out the transaction wrapper.
    for (const statement of sql.replace(/^\s*--.*$/gm, "").split(/;\s*$/m)) {
      if (statement.trim() && !/^\s*(SET|START|COMMIT)/.test(statement)) await db.$executeRawUnsafe(statement);
    }

    const { members } = await history.readHistoryStandings(now);
    assert.deepEqual(members.map((m) => [m.name, m.dkp, m.attendance, m.alts]), [
      ["Ccc", "0.20", "0% (0/1)", undefined],
      ["Aaa", "0.15", "100% (1/1)", ["Bbb"]],
    ]);
    const character = await history.getCharacterHistory("bbb", 1, now);
    assert.deepEqual(character.totals, { earned: "1.20", spent: "0.05", adjusted: "-1.00" });
    assert.deepEqual(character.attendance.map((a) => a.value), ["100% (1/1)", "50% (1/2)", "50% (1/2)", "100% (1/1)"]);
    assert.equal(character.raidTotal, 2);
    assert.equal((await history.listItems(1, "0% Q")).total, 1);
    assert.equal((await history.listItems(1, "_")).total, 0);
    assert.equal((await history.listRaids(1, 5)).total, 2);
    const detail = await history.getRaid(10);
    assert.equal(detail.raid.note, "It's\\here");
    assert.equal(detail.attendees.length, 2);
    assert.equal((await history.listEvents()).events.length, 2);
  });
});
