import { readFile } from "node:fs/promises";
import { clean, formatUnits, memberIndex, units, type EqdkpTables } from "./eqdkp.js";

const SCHEMAS = ["004-raid-history.sql", "005-raid-uploads.sql", "006-raid-deletions.sql", "008-loot-entries.sql"]
  .map((file) => new URL(`../../prisma/schema-versions/${file}`, import.meta.url));

// Reloading replaces every history table, so stop if that would undo changes made on this site.
const GUARD = [
  "CREATE OR REPLACE TABLE `HistoryImportGuard` (`raids_changed_on_this_site` INT CHECK (`raids_changed_on_this_site` = 0));",
  "INSERT INTO `HistoryImportGuard` SELECT 1 FROM `Raid` WHERE `createdBy` IS NOT NULL UNION ALL SELECT 1 FROM `RaidDeletion`"
    + " UNION ALL SELECT 1 FROM `LootItem` WHERE `createdBy` IS NOT NULL UNION ALL SELECT 1 FROM `LootRemoval`"
    + " UNION ALL SELECT 1 FROM `DkpAdjustment` WHERE `createdBy` IS NOT NULL LIMIT 1;",
  "DROP TABLE `HistoryImportGuard`;",
];

const text = (value: string) => (value ? `'${value.replace(/\\/g, "\\\\").replace(/'/g, "''")}'` : "NULL");
const amount = (value: string) => formatUnits(units(value));
const integer = (value: string) => {
  if (!/^\d+$/.test(value)) throw new Error("Unexpected number in backup.");
  return Number(value);
};

function replace(table: string, columns: string[], rows: (string | number)[][]): string[] {
  const statements = [`DELETE FROM \`${table}\`;`];
  for (let start = 0; start < rows.length; start += 1000) {
    const values = rows.slice(start, start + 1000).map((row) => `(${row.join(", ")})`);
    statements.push(
      `INSERT INTO \`${table}\` (${columns.map((c) => `\`${c}\``).join(", ")}) VALUES\n${values.join(",\n")};`,
    );
  }
  return statements;
}

/** A script that creates the history tables and replaces their contents; safe to run again. */
export async function historySql(tables: EqdkpTables) {
  const { byId, mainOf, ranks, classOf } = memberIndex(tables);
  const raidIds = new Set(tables.raids.map((raid) => raid.raid_id));
  const raidRef = (id: string) => (raidIds.has(id) ? integer(id) : "NULL");
  const excluded = new Set(
    tables.multidkp2event.filter((row) => row.multidkp2event_no_attendance === "1").map((row) => row.multidkp2event_event_id),
  );

  const characters = tables.members.map((m) => [
    integer(m.member_id), text(clean(m.member_name)), text(classOf(m)),
    text(ranks.get(m.member_rank_id) ?? ""), integer(mainOf(m.member_id)), m.member_status === "1" ? 1 : 0,
  ]);
  const events = tables.events.map((e) => [
    integer(e.event_id), text(clean(e.event_name)), amount(e.event_value), excluded.has(e.event_id) ? 1 : 0,
  ]);
  const raids = tables.raids.map((r) => [
    integer(r.raid_id), integer(r.event_id), integer(r.raid_date),
    text(r.raid_note === "NULL" ? "" : clean(r.raid_note)), amount(r.raid_value),
  ]);
  const attendees = [...new Set(
    tables.raid_attendees
      .filter((a) => raidIds.has(a.raid_id) && byId.has(a.member_id))
      .map((a) => `${integer(a.raid_id)},${integer(a.member_id)}`),
  )].map((pair) => pair.split(","));
  const items = tables.items.filter((i) => byId.has(i.member_id)).map((i) => [
    integer(i.item_id), text(clean(i.item_name) || "Unknown item"), integer(i.member_id), raidRef(i.raid_id),
    amount(i.item_value), integer(i.item_date),
  ]);
  const adjustments = tables.adjustments.filter((a) => byId.has(a.member_id)).map((a) => [
    integer(a.adjustment_id), integer(a.member_id), raidRef(a.raid_id), amount(a.adjustment_value),
    text(a.adjustment_reason === "NULL" ? "" : clean(a.adjustment_reason)), integer(a.adjustment_date),
  ]);
  // EQdkp pays a repeated attendance row twice; keep those balances, visibly.
  const raidsById = new Map(tables.raids.map((raid) => [raid.raid_id, raid]));
  const seen = new Set<string>();
  let adjustmentId = adjustments.reduce((highest, row) => Math.max(highest, Number(row[0])), 0);
  for (const { raid_id, member_id } of tables.raid_attendees) {
    const raid = raidsById.get(raid_id);
    if (!raid || !byId.has(member_id)) continue;
    const pair = `${raid_id},${member_id}`;
    if (seen.has(pair)) {
      adjustments.push([
        ++adjustmentId, integer(member_id), integer(raid_id), amount(raid.raid_value),
        text("Duplicate attendance entry carried over from the old site"), integer(raid.raid_date),
      ]);
    }
    seen.add(pair);
  }

  const sql = [
    "SET NAMES utf8mb4;",
    ...await Promise.all(SCHEMAS.map(async (schema) => (await readFile(schema, "utf8")).trim())),
    ...GUARD,
    "START TRANSACTION;",
    ...replace("RosterCharacter", ["id", "name", "className", "guildRank", "poolId", "active"], characters),
    ...replace("RaidEvent", ["id", "name", "value", "noAttendance"], events),
    ...replace("Raid", ["id", "eventId", "raidedAt", "note", "value"], raids),
    ...replace("RaidAttendee", ["raidId", "characterId"], attendees),
    ...replace("LootItem", ["id", "name", "characterId", "raidId", "value", "awardedAt"], items),
    ...replace("DkpAdjustment", ["id", "characterId", "raidId", "value", "reason", "adjustedAt"], adjustments),
    "COMMIT;",
    "",
  ].join("\n");
  const counts = {
    characters: characters.length, events: events.length, raids: raids.length,
    attendance: attendees.length, items: items.length, adjustments: adjustments.length,
  };
  return { sql, counts };
}
