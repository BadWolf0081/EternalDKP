import { db } from "./profiles.js";
import type { SnapshotMember } from "./standings.js";

/** Returns null when the database holds no imported standings. */
export async function readStandingsTable() {
  const rows = await db.standingsCharacter.findMany({ orderBy: { position: "asc" } });
  if (!rows.length) return null;
  const members: SnapshotMember[] = rows.map((row) => ({
    id: row.position,
    name: row.name,
    dkp: row.dkp.toFixed(Math.max(2, row.dkp.decimalPlaces())),
    attendance: row.attendance,
    attendancePercent: row.attendance === "N/A" ? null : Number.parseInt(row.attendance, 10),
    rank: row.guildRank ?? undefined,
    className: row.className ?? undefined,
    lastRaid: row.lastRaid ?? undefined,
    lastItem: row.lastItem ?? undefined,
    lastItemDate: row.lastItemDate ?? undefined,
    type: row.type ?? undefined,
    alts: row.alts?.split(","),
    inactive: row.inactive || undefined,
  }));
  return { members, updatedAt: rows[0].importedAt.toISOString() };
}
