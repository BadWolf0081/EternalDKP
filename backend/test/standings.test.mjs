import assert from "node:assert/strict";
import test from "node:test";
import { parseMemberSnapshot } from "../dist/services/standings.js";

test("parses ranked member rows and preserves the source values", () => {
  const text = "\uFEFF1\r\n\tExampleMage\t12.34\t75% (3/4)\tMember\r\n2\tExampleCleric\t-7.50\tN/A";
  assert.deepEqual(parseMemberSnapshot(text).map(({ name, dkp, attendance }) => ({ name, dkp, attendance })), [
    { name: "ExampleMage", dkp: "12.34", attendance: "75% (3/4)" },
    { name: "ExampleCleric", dkp: "-7.50", attendance: "N/A" },
  ]);
});

test("reads the EQdkp detail columns, including members with no item", () => {
  const text = "#\tName\tCurrent\tRaids (30 days)\n" +
    "1\tExampleKnight\t10.00\t50% (1/2)\tJunior Officer\t Shadow Knight\t12.28.26\t Example Lining\t11.01.26\tMain\n" +
    "2\tExampleMage\t5.00\t50% (1/2)\tMember\tMagician\t12.21.26\t\t\tMain";
  const [knight, mage] = parseMemberSnapshot(text);
  assert.deepEqual(
    [knight.rank, knight.className, knight.lastRaid, knight.lastItem, knight.lastItemDate, knight.type],
    ["Junior Officer", "Shadow Knight", "12.28.26", "Example Lining", "11.01.26", "Main"],
  );
  assert.deepEqual([mage.lastRaid, mage.lastItem, mage.lastItemDate, mage.type], ["12.21.26", undefined, undefined, "Main"]);
});

test("rejects invalid snapshots instead of returning partial data", () => {
  assert.throws(() => parseMemberSnapshot("1\nExample\t1.00\t120% (2/3)"), /invalid attendance/);
  assert.throws(() => parseMemberSnapshot("1\nExample\t1.00001\t50% (1/2)"), /DKP amount/);
  assert.throws(() => parseMemberSnapshot("1\nExample\t1.00\t50% (3/2)"), /invalid attendance/);
  assert.throws(() => parseMemberSnapshot("1\nExample\t1.00\t50% (1/2)\n2"), /last rank/);
  assert.throws(() => parseMemberSnapshot(""), /No member rows/);
  assert.throws(() => parseMemberSnapshot("1\tExample\t1\tN/A\n2\texample\t2\tN/A"), /duplicate/);
  assert.throws(() => parseMemberSnapshot("x".repeat(1_000_001)), /1 MB/);
});
