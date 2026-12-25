import assert from "node:assert/strict";
import test from "node:test";
import { parseMemberSnapshot, sortSnapshotMembers } from "../src/memberSnapshot.ts";

const example = [
  "1",
  "\tExampleMage\t90071992547409.0002\t75% (3/4)\tMember\tclass 5 Magician",
  "2\tExampleCleric\t90071992547409.0001\t100% (4/4)\tMember",
  "3",
  "\tExampleWarrior\t-7.50\tN/A\tGuest",
].join("\r\n");

test("parses ranked, tab-separated snapshots without recalculating reported values", () => {
  const members = parseMemberSnapshot(`\uFEFF${example}`);
  assert.deepEqual(members.map(({ name, dkp, attendance }) => ({ name, dkp, attendance })), [
    { name: "ExampleMage", dkp: "90071992547409.0002", attendance: "75% (3/4)" },
    { name: "ExampleCleric", dkp: "90071992547409.0001", attendance: "100% (4/4)" },
    { name: "ExampleWarrior", dkp: "-7.50", attendance: "N/A" },
  ]);
});

test("sorts by name, reported attendance, and exact DKP in both directions", () => {
  const members = parseMemberSnapshot(example);
  const names = (field, direction) => sortSnapshotMembers(members, field, direction).map((member) => member.name);
  assert.deepEqual(names("name", "ascending"), ["ExampleCleric", "ExampleMage", "ExampleWarrior"]);
  assert.deepEqual(names("name", "descending"), ["ExampleWarrior", "ExampleMage", "ExampleCleric"]);
  assert.deepEqual(names("attendance", "ascending"), ["ExampleMage", "ExampleCleric", "ExampleWarrior"]);
  assert.deepEqual(names("attendance", "descending"), ["ExampleCleric", "ExampleMage", "ExampleWarrior"]);
  assert.deepEqual(names("dkp", "ascending"), ["ExampleWarrior", "ExampleCleric", "ExampleMage"]);
  assert.deepEqual(names("dkp", "descending"), ["ExampleMage", "ExampleCleric", "ExampleWarrior"]);
  assert.equal(members[0].name, "ExampleMage");
});

test("rejects malformed, incomplete, and oversized input rather than showing partial data", () => {
  assert.throws(() => parseMemberSnapshot("1\nExample\t1.00\t120% (2/3)"), /invalid attendance/);
  assert.throws(() => parseMemberSnapshot("1\nExample\t1.00001\t50% (1/2)"), /DKP amount/);
  assert.throws(() => parseMemberSnapshot("1\nExample\t1.00\t50% (3/2)"), /invalid attendance/);
  assert.throws(() => parseMemberSnapshot(`${example}\n4`), /last rank/);
  assert.throws(() => parseMemberSnapshot(""), /No member rows/);
  assert.throws(() => parseMemberSnapshot("x".repeat(1_000_001)), /1 MB/);
});
