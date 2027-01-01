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
  assert.deepEqual(await profiles.get(user), { mainCharacter: main, alts: [alt.toUpperCase()], pendingMain: null, pendingAlts: [], pendingOfficerMain: null });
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
  assert.deepEqual(await profiles.get(user), { mainCharacter: alt, alts: [extra, main], pendingMain: null, pendingAlts: [], pendingOfficerMain: null });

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
  assert.deepEqual(await profiles.get(user), { mainCharacter: alt, alts: [], pendingMain: null, pendingAlts: [], pendingOfficerMain: null });
  await profiles.save(other, main, []);

  await profiles.unlink(user, alt, "admin");
  assert.equal((await profiles.get(user)).mainCharacter, null);
  assert.deepEqual(await linked(), { username: "renamed", mainCharacter: null, alts: null });
  assert.ok((await profiles.listLinked()).every((member) => member.discordId !== user));
  assert.equal(await db.characterUnlink.count({ where: { discordId: user, unlinkedBy: "admin" } }), 2);
  await profiles.save(user, extra, []);
  assert.equal((await profiles.get(user)).mainCharacter, extra);

  let reload;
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
    const load = async () => {
      // The pool may use a different connection per statement, so leave out the transaction wrapper.
      for (const statement of sql.replace(/^\s*--.*$/gm, "").split(/;\s*$/m)) {
        if (statement.trim() && !/^\s*(SET|START|COMMIT)/.test(statement)) await db.$executeRawUnsafe(statement);
      }
    };
    await load();
    reload = load;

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

    // A linked main picks up the old site's alts, and both pages list the same ones.
    await profiles.save("sync", "Aaa", ["Newbie"]);
    assert.deepEqual((await profiles.get("sync")).alts, ["Newbie", "Bbb"]);
    const alts = async () => (await history.readHistoryStandings(now)).members.find((m) => m.name === "Aaa").alts;
    assert.deepEqual(await alts(), ["Bbb", "Newbie"]);

    // Unlinking an old-site alt separates it, so it does not come back.
    await profiles.unlink("sync", "Bbb", "admin");
    assert.deepEqual((await profiles.get("sync")).alts, ["Newbie"]);
    assert.deepEqual(await alts(), ["Newbie"]);

    await profiles.unlink("sync", "Aaa", "admin");
    await load();
  });

  await t.test("item previews are fetched once, as plain text, for exact known names only", async (s) => {
    const { getItemDetail } = await import("../dist/services/items.js");
    await db.itemDetail.deleteMany();
    const page = (name) => `<div class="eqitem eqitemlive"><span class="iname">${name}</span><br>
STR: +7<span class="herosta">+3</span>  DEX: +5<br><a href="/x">Stun &amp; Snap</a><img src=x onerror=alert(1)><br></div>
<a href="https://everquest.allakhazam.com/db/item/42">source</a>`;
    let reply = () => new Response(page("100% Quill"));
    const remote = s.mock.method(globalThis, "fetch", async () => reply());

    assert.equal(await getItemDetail("Not in our history"), null);
    assert.equal(remote.mock.callCount(), 0);

    reply = () => new Response("", { status: 500 });
    await assert.rejects(getItemDetail("100% Quill"), /500/);
    reply = () => new Response(page("100% Quill"));
    const [first, second] = await Promise.all([getItemDetail("100% Quill"), getItemDetail("100% quill")]);
    assert.deepEqual(first.item, {
      name: "100% Quill",
      lines: [[{ text: "STR: +7" }, { text: "+3", hero: true }, { text: "  DEX: +5" }], [{ text: "Stun & Snap" }]],
      url: "https://everquest.allakhazam.com/db/item/42",
    });
    assert.deepEqual(second, first);
    assert.deepEqual(await getItemDetail("100% Quill"), first);
    assert.equal(remote.mock.callCount(), 2);

    // A partial match is not this item, and the miss is remembered.
    await db.itemDetail.deleteMany();
    reply = () => new Response(page("Minor 100% Quill"));
    assert.deepEqual(await getItemDetail("100% Quill"), { item: null });
    assert.deepEqual(await getItemDetail("100% Quill"), { item: null });
    assert.equal(remote.mock.callCount(), 3);
  });

  await t.test("raid uploads pay each pool's main once and hold unapproved characters", async () => {
    const raids = await import("../dist/services/raids.js");
    const history = await import("../dist/services/history.js");
    const dkp = async () => Object.fromEntries((await history.readHistoryStandings()).members.map((m) => [m.name, m.dkp]));
    const dump = (...names) => names.map((name, i) => `0\t${name}\t130\tRogue\t${i ? "" : "Raid Leader"}\t`).join("\r\n");
    const now = Math.floor(Date.now() / 1000);
    let posted = 0;
    const upload = (names, extraFields = {}) => ({
      dump: dump(...names), eventName: "Raid", value: "2.4", raidedAt: now - ++posted * 100_000, note: null,
      uploadKey: `00000000-0000-4000-8000-${String(posted).padStart(12, "0")}`, allowDuplicate: false, ...extraFields,
    });
    const pending = async (name) => (await raids.listNewCharacters()).find((c) => c.name === name);
    await db.characterClaim.deleteMany();
    await db.characterProfile.updateMany({ data: { mainCharacter: "", alts: "[]" } });

    // An alt with its own DKP only joins the pool once an admin agrees.
    const member = "m" + run;
    await assert.rejects(profiles.save(member, "Bbb", []), /alt of Aaa/);
    await profiles.save(member, "Aaa", ["Ccc", "Newalt"], "Member");
    assert.deepEqual((await profiles.get(member)).pendingAlts, ["Ccc"]);
    await assert.rejects(profiles.save("thief" + run, "Ccc", []), /another member/);
    assert.equal((await dkp()).Ccc, "0.20");
    const [request] = await profiles.listAltRequests();
    await profiles.decideAlt(request.id, "admin", true);
    await assert.rejects(profiles.decideAlt(request.id, "admin", true), /no longer pending/);
    assert.deepEqual(await dkp(), { Aaa: "0.35" });
    await profiles.unlink(member, "Ccc", "admin");
    assert.deepEqual(await dkp(), { Ccc: "0.20", Aaa: "0.15" });

    // Only an alt present: the main is paid. Main and alt present: paid once.
    await raids.postRaid(upload(["Bbb"]), "admin");
    const both = upload(["Aaa", "Bbb", "Newalt", "Zed"]);
    assert.deepEqual((await raids.previewRaid(both.dump)).map((a) => [a.name, a.status, a.isNew]), [
      ["Aaa", "main", false], ["Bbb", "alt", false], ["Newalt", "alt", true], ["Zed", "pending", true],
    ]);
    assert.equal(await pending("Zed"), undefined, "a preview must not save anything");
    const first = await raids.postRaid(both, "admin");
    assert.equal(await raids.postRaid(both, "admin"), first);
    await assert.rejects(raids.postRaid({ ...both, uploadKey: upload([]).uploadKey }, "admin"), /already posted/);
    assert.deepEqual(await dkp(), { Aaa: "4.95", Ccc: "0.20", Zed: "0.00" });
    await raids.postRaid(upload(["Newalt"]), "admin");
    assert.equal((await dkp()).Aaa, "7.35");

    const zed = await pending("Zed");
    await raids.decideCharacter(zed.id, { action: "main" }, "admin");
    await assert.rejects(raids.decideCharacter(zed.id, { action: "main" }, "admin"), /no longer waiting/);
    assert.equal((await dkp()).Zed, "2.40");

    // Marked as an alt: held DKP goes to the main, but not for a raid the main was already paid for.
    await raids.postRaid(upload(["Yan", "Ccc"]), "admin");
    await raids.postRaid(upload(["Yan"]), "admin");
    await raids.decideCharacter((await pending("Yan")).id, { action: "alt", altOf: "Ccc" }, "admin");
    assert.equal((await dkp()).Ccc, "5.00");

    await raids.postRaid(upload(["Bad"]), "admin");
    await raids.decideCharacter((await pending("Bad")).id, { action: "reject" }, "admin");
    await raids.postRaid(upload(["Bad"]), "admin");
    assert.equal((await dkp()).Bad, undefined);
    await assert.rejects(raids.postRaid(upload(["Not a name"]), "admin"), /not a raid dump row/);

    // A withdrawn request can be made again; there is nothing left to withdraw or approve.
    await profiles.save(member, "Aaa", ["Newalt"], "Member");
    await profiles.requestMainChange(member, "Member", "Newalt");
    await profiles.withdrawMainChange(member);
    assert.equal((await profiles.get(member)).pendingMain, null);
    await assert.rejects(profiles.withdrawMainChange(member), /no longer pending/);

    // Deleting a raid takes back its DKP, including DKP released on approval; loot blocks it.
    const paidRaid = (await db.dkpAdjustment.findFirst({ where: { createdBy: { not: null } } })).raidId;
    assert.equal((await history.getRaid(paidRaid)).deletable, true);
    const total = async () => Object.values(await dkp()).reduce((sum, value) => sum + Number(value), 0).toFixed(2);
    const before = await total();
    // This raid paid Aaa at upload and Zed on approval.
    await raids.deleteRaid(paidRaid, "admin");
    assert.equal(await total(), (Number(before) - 4.8).toFixed(2));
    assert.equal((await dkp()).Zed, "0.00");
    assert.equal(await history.getRaid(paidRaid), null);
    assert.equal(await db.raidDeletion.count({ where: { raidId: paidRaid, deletedBy: "admin" } }), 1);
    await assert.rejects(raids.deleteRaid(paidRaid, "admin"), /no longer exists/);
    await assert.rejects(raids.deleteRaid(10, "admin"), /loot or adjustments/);

    // Loot charges the discounted price exactly once; removing it returns the DKP.
    const loot = await import("../dist/services/loot.js");
    const spent = (await dkp()).Aaa;
    const raidId = (await db.raid.findFirst({ where: { createdBy: { not: null } } })).id;
    const entry = { character: "bbb", itemName: "100% quill", basePrice: "64", discount: 65, entryKey: upload([]).uploadKey };
    const added = await loot.addLoot(raidId, entry, "admin");
    assert.equal(added.value, "22.40");
    assert.deepEqual(await loot.addLoot(raidId, entry, "admin"), added);
    await assert.rejects(loot.addLoot(raidId + 1, entry, "admin"), /another raid/);
    assert.equal((await dkp()).Aaa, (Number(spent) - 22.4).toFixed(2));
    const [row] = (await history.getRaid(raidId)).items;
    assert.deepEqual([row.name, row.buyer], ["100% Quill", "Bbb"]);
    assert.equal((await loot.lootOptions()).items.find((i) => i.name === "100% Quill").price, "64.00");
    await assert.rejects(loot.addLoot(raidId, { ...entry, character: "Nobody", entryKey: upload([]).uploadKey }, "admin"),
      /not a known character/);
    await loot.removeLoot(added.itemId, "admin");
    assert.equal((await dkp()).Aaa, spent);
    assert.equal(await db.lootRemoval.count({ where: { itemId: added.itemId } }), 1);
    await assert.rejects(loot.removeLoot(added.itemId, "admin"), /already been removed/);

    // Undoing a removal charges the pool again, once.
    const [removed] = await loot.listRemovedLoot("Aaa");
    assert.deepEqual([removed.id, removed.buyer, removed.value], [added.itemId, "Bbb", "22.40"]);
    await loot.restoreLoot(added.itemId, "admin");
    assert.equal((await dkp()).Aaa, (Number(spent) - 22.4).toFixed(2));
    assert.deepEqual(await loot.listRemovedLoot("Aaa"), []);
    await assert.rejects(loot.restoreLoot(added.itemId, "admin"), /already been undone/);
    await loot.removeLoot(added.itemId, "admin");

    // A looter first seen in a log joins as an alt or a main; a bad request leaves nothing behind.
    await assert.rejects(raids.addCharacter("Lootalt", { action: "alt", altOf: "Nobody" }, "admin"), /approved character/);
    await raids.addCharacter("Lootalt", { action: "alt", altOf: "Aaa" }, "admin");
    assert.equal((await loot.lootOptions()).owners.Lootalt, "Aaa");
    await assert.rejects(raids.addCharacter("lootalt", { action: "main" }, "admin"), /already on the roster/);

    // Bulk adjustments post once per key; percentages use each balance and skip empty ones.
    const adjustments = await import("../dist/services/adjustments.js");
    const { members } = await history.readHistoryStandings();
    const rich = members.find((m) => m.name === "Aaa");
    const broke = members.find((m) => Number(m.dkp) <= 0);
    const memberIds = [rich.id, ...(broke ? [broke.id] : [])];
    const percent = { memberIds, mode: "percent", value: "-10" };
    const change = Math.round(Number(rich.dkp) * 10) / 100;
    assert.equal((await adjustments.previewAdjustment(percent)).find((m) => m.id === rich.id).change,
      (-change).toFixed(2));
    const batch = { ...percent, reason: "Decay", entryKey: upload([]).uploadKey };
    assert.deepEqual(await adjustments.postAdjustment(batch, "admin"), { count: 1 });
    assert.deepEqual(await adjustments.postAdjustment(batch, "admin"), { count: 1 });
    assert.equal((await dkp()).Aaa, (Number(rich.dkp) - change).toFixed(2));
    await adjustments.postAdjustment(
      { memberIds, mode: "percent", value: "-100", reason: "Reset", entryKey: upload([]).uploadKey }, "admin");
    assert.equal((await dkp()).Aaa, "0.00");
    await assert.rejects(adjustments.previewAdjustment({ ...percent, memberIds: [999999] }), /member list has changed/);

    // Decay starts after the grace period, repeats once per interval and stops at zero.
    const decay = await import("../dist/services/decay.js");
    await adjustments.postAdjustment(
      { memberIds: [rich.id], mode: "amount", value: "30", reason: "Seed", entryKey: upload([]).uploadKey }, "admin");
    const DAY = 86_400;
    const last = Number((await history.getCharacterHistory("Aaa", 1)).raids[0].raidedAt);
    const settings = { enabled: true, graceDays: 90, amount: "20", intervalDays: 7 };
    await decay.saveDecay(settings, "admin", last + 89 * DAY);
    const after = async (days) => {
      await decay.runDecay(last + days * DAY);
      return (await dkp()).Aaa;
    };
    assert.equal(await after(89), "30.00");
    assert.equal(await after(90), "10.00");
    assert.equal(await after(96), "10.00");
    assert.equal(await after(97), "0.00");
    await decay.saveDecay({ ...settings, enabled: false }, "admin");
    assert.equal(await decay.runDecay(last + 200 * DAY), 0);

    const site = await import("../dist/services/site.js");
    await db.siteSetting.deleteMany();
    assert.equal((await site.getSite()).guildName, "Echoes in Eternity");
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
    await site.saveBanner(`data:image/png;base64,${png.toString("base64")}`, "admin");
    await site.saveNames("Guild", "Server", "admin");
    assert.deepEqual(await site.getBanner(), { bytes: png, type: "image/png" });
    await assert.rejects(site.saveBanner("data:image/png;base64,PHN2Zz4=", "admin"), /PNG, JPEG or WebP/);
    await site.saveBanner(null, "admin");
    assert.deepEqual(await site.getSite(), { guildName: "Guild", serverName: "Server", bannerUrl: null });
  });

  await t.test("officer characters wait for an admin to verify the claim", async () => {
    const character = async (name, guildRank, poolId) => {
      const row = await db.rosterCharacter.create({ data: { name, guildRank, poolId: poolId ?? 0 } });
      if (poolId) return row;
      return db.rosterCharacter.update({ where: { id: row.id }, data: { poolId: row.id } });
    };
    const chief = await character("Chief", "Officer");
    await character("Chiefalt", "Alt", chief.id);
    await character("Helper", "Junior Officer");
    await character("Grunt", "Member");
    const claimant = "c" + run;
    const requests = async () => (await profiles.listAltRequests()).filter((r) => r.discordId === claimant);

    // Claiming any character of an officer as a main links nothing until verified.
    await profiles.save(claimant, "Chief", ["Grunt"], "Claimant");
    let profile = await profiles.get(claimant);
    assert.deepEqual([profile.mainCharacter, profile.pendingOfficerMain], [null, "Chief"]);
    const [claim] = await requests();
    assert.deepEqual([claim.asMain, claim.rankClaim], [true, true]);
    await assert.rejects(profiles.decideAlt(claim.id, "officer", true), /Only an admin/);
    await profiles.decideAlt(claim.id, "admin", true, true);
    profile = await profiles.get(claimant);
    assert.equal(profile.mainCharacter, "Chief");
    assert.deepEqual(profile.alts.sort(), ["Chiefalt", "Grunt"]);

    // An officer character added as an alt is held too; admins skip the wait for their own.
    await profiles.save(claimant, "Chief", [...profile.alts, "Helper"], "Claimant");
    assert.deepEqual((await profiles.get(claimant)).pendingAlts, ["Helper"]);
    const [held] = await requests();
    await profiles.decideAlt(held.id, "admin", false, true);
    await profiles.save("boss" + run, "Helper", [], "Boss", true);
    assert.equal((await profiles.get("boss" + run)).mainCharacter, "Helper");

    const { accessFor, saveLevels } = await import("../dist/services/access.js");
    const { default: discord } = await import("../dist/services/discord.js");
    const { default: config } = await import("../dist/config.js");
    Object.assign(config.get().discord, { serverId: "1", adminRoleId: "9" });
    discord.hasAdminRole = async () => false;
    discord.getGuildMember = async () => ({ roles: ["5"] });
    assert.deepEqual((await accessFor("x")).permissions, []);
    await saveLevels([
      { level: "officer", rankName: "Officer", roleId: "4", permissions: ["site"] },
      { level: "junior", rankName: "Junior Officer", roleId: "5", permissions: ["loot"] },
    ], "admin");
    assert.deepEqual(await accessFor("x"), { isAdmin: false, permissions: ["loot"] });

    const { getGear, readSlots, saveGear } = await import("../dist/services/gear.js");
    assert.equal(readSlots([{ slot: "Bank1", name: "X", augments: [] }]), null);
    const worn = readSlots([{ slot: "Head", name: "Cap " + run, augments: ["Gem " + run] }]);
    await assert.rejects(saveGear("Grunt", "stranger", worn), /your own characters/);
    await saveGear("Grunt", claimant, worn);
    const gear = await getGear("grunt", claimant);
    assert.deepEqual(gear.slots, worn);
    assert.equal(gear.canUpload, true);
    assert.equal((await getGear("Grunt", "stranger")).canUpload, false);
  });
});
