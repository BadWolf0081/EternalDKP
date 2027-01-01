import assert from "node:assert/strict";
import test from "node:test";
import { entryKey, logOwner, parseLootLine, readLootLog } from "../src/lootLog.ts";

const line = (message) => `[Tue Dec 29 17:16:07 2026] ${message}`;

test("reads your own and others' loot, and nothing quoted in chat", () => {
  const owner = logOwner("eqlog_Examplemage_povar.txt");
  const own = parseLootLine(line("--You have looted a Band from the Deep from Gor, the Keeper's corpse.--"), owner);
  assert.deepEqual([own.looter, own.item, own.quantity], ["Examplemage", "Band from the Deep", 1]);
  assert.equal(own.at, new Date(2026, 11, 29, 17, 16, 7).getTime() / 1000);
  const other = parseLootLine(line("--Examplerogue has looted 2 Example Rune from a chest.--\r"), owner);
  assert.deepEqual([other.looter, other.item, other.quantity], ["Examplerogue", "Example Rune", 2]);
  assert.equal(parseLootLine(line("X tells the guild, '--Y has looted a Ring from a rat's corpse.--'"), owner), null);
  assert.equal(parseLootLine(line("--You have looted a Ring from a rat's corpse.--"), logOwner("log.txt")), null);
});

test("streams a file and gives each drop a stable key", async () => {
  const text = `${line("You say, 'hi'")}\r\n${line("--Abc has looted an Orb from a rat's corpse.--")}`;
  const drops = await readLootLog(new File([text], "eqlog_Abc_povar.txt"));
  assert.deepEqual(drops.map((d) => d.item), ["Orb"]);
  assert.match(entryKey("a|b"), /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
  assert.equal(entryKey("a|b"), entryKey("a|b"));
  assert.notEqual(entryKey("a|b"), entryKey("a|c"));
});
