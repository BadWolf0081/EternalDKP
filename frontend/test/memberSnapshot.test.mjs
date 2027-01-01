import assert from "node:assert/strict";
import test from "node:test";
import { rankByDkp, sortSnapshotMembers } from "../src/memberSnapshot.ts";

const example = [
  { id: 1, name: "ExampleMage", dkp: "90071992547409.0002", attendance: "75% (3/4)", attendancePercent: 75 },
  { id: 2, name: "ExampleCleric", dkp: "90071992547409.0001", attendance: "100% (4/4)", attendancePercent: 100 },
  { id: 3, name: "ExampleWarrior", dkp: "-7.50", attendance: "N/A", attendancePercent: null },
];

test("sorts by name, reported attendance, and exact DKP in both directions", () => {
  const members = example;
  const names = (field, direction) => sortSnapshotMembers(members, field, direction).map((member) => member.name);
  assert.deepEqual(names("name", "ascending"), ["ExampleCleric", "ExampleMage", "ExampleWarrior"]);
  assert.deepEqual(names("name", "descending"), ["ExampleWarrior", "ExampleMage", "ExampleCleric"]);
  assert.deepEqual(names("attendance", "ascending"), ["ExampleMage", "ExampleCleric", "ExampleWarrior"]);
  assert.deepEqual(names("attendance", "descending"), ["ExampleCleric", "ExampleMage", "ExampleWarrior"]);
  assert.deepEqual(names("dkp", "ascending"), ["ExampleWarrior", "ExampleCleric", "ExampleMage"]);
  assert.deepEqual(names("dkp", "descending"), ["ExampleMage", "ExampleCleric", "ExampleWarrior"]);
  assert.equal(members[0].name, "ExampleMage");
});

test("ranks by exact DKP and shares a rank between ties", () => {
  const ranks = rankByDkp([...example, { ...example[1], id: 4, name: "ExampleBard" }]);
  assert.deepEqual([1, 2, 4, 3].map((id) => ranks.get(id)), [1, 2, 2, 4]);
});
