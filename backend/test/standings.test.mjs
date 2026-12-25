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

test("rejects invalid snapshots instead of returning partial data", () => {
  assert.throws(() => parseMemberSnapshot("1\nExample\t1.00\t120% (2/3)"), /invalid attendance/);
  assert.throws(() => parseMemberSnapshot("1\nExample\t1.00001\t50% (1/2)"), /DKP amount/);
  assert.throws(() => parseMemberSnapshot("1\nExample\t1.00\t50% (3/2)"), /invalid attendance/);
  assert.throws(() => parseMemberSnapshot("1\nExample\t1.00\t50% (1/2)\n2"), /last rank/);
  assert.throws(() => parseMemberSnapshot(""), /No member rows/);
  assert.throws(() => parseMemberSnapshot("x".repeat(1_000_001)), /1 MB/);
});
