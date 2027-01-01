import assert from "node:assert/strict";
import test from "node:test";
import { convertEqdkpBackup } from "../dist/services/eqdkp.js";
import { parseMemberSnapshot } from "../dist/services/standings.js";

const insert = (table, columns, values) =>
  `INSERT INTO \`eqdkp23_${table}\` (${columns.map((c) => `\`${c}\``).join(", ")}) VALUES (${values});`;
const member = (id, name, status, main) => insert(
  "members",
  ["member_id", "member_name", "member_status", "member_rank_id", "member_main_id", "profiledata"],
  `${id}, '${name}', ${status}, 1, ${main}, '{"class":"16"}'`,
);

test("pools alt DKP and attendance into the main using exact math", async () => {
  const backup = [
    insert("users", ["user_password"], "'ignored'"),
    member(1, "Aaa", 1, 1),
    member(2, "Bbb", 0, 1),
    member(3, "Gone", 0, 3),
    insert("raids", ["raid_id", "event_id", "raid_date", "raid_value"], "10, 5, 1798513320, 0.1"),
    insert("raids", ["raid_id", "event_id", "raid_date", "raid_value"], "11, 5, 1798513400, 0.2"),
    insert("raid_attendees", ["raid_id", "member_id"], "10, 1"),
    insert("raid_attendees", ["raid_id", "member_id"], "11, 2"),
    insert("items", ["item_name", "member_id", "item_value", "item_date"], "'Quill&#39;s\\' Edge', 2, 0.05, 1798513400"),
    insert("adjustments", ["member_id", "adjustment_value"], "1, -1"),
  ];

  const rows = parseMemberSnapshot(await convertEqdkpBackup(backup));

  assert.equal(rows.length, 2);
  const [gone, pooled] = rows;
  assert.deepEqual([gone.name, gone.dkp, gone.inactive], ["Gone", "0.00", true]);
  assert.equal(pooled.dkp, "-0.75");
  assert.equal(pooled.attendance, "100% (2/2)");
  assert.equal(pooled.lastItem, "Quill's' Edge");
  assert.equal(pooled.lastRaid, "12.28.26");
  assert.deepEqual(pooled.alts, ["Bbb"]);
  assert.equal(pooled.inactive, undefined);
});
