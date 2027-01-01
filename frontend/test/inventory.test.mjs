import assert from "node:assert/strict";
import test from "node:test";
import { parseInventory } from "../src/inventory.ts";

const file = [
  "Location\tName\tID\tCount\tSlots",
  "Ear\tFirst Earring\t1\t1\t6",
  "Ear-Slot1\tEmpty\t0\t0\t0",
  "Ear-Slot2\tA Gem\t2\t1\t6",
  "Ear\tSecond Earring\t3\t1\t6",
  "Secondary\tEmpty\t0\t0\t0",
  "General1\tBackpack\t4\t1\t8",
  "General1-Slot1\tSecret Thing\t5\t1\t0",
  "Bank1\tHead\t6\t1\t0",
].join("\r\n");

test("reads only worn equipment, keeping paired slots and augments apart", () => {
  assert.deepEqual(parseInventory(file), [
    { slot: "Ear1", name: "First Earring", augments: ["A Gem"] },
    { slot: "Ear2", name: "Second Earring", augments: [] },
    { slot: "Secondary", name: null, augments: [] },
  ]);
});

test("rejects a file with nothing worn", () => {
  assert.deepEqual(parseInventory("[Wed May 13 19:46:58 2026] You say, 'hello'"), []);
});
