// Read-only queries over the raid history. DKP and attendance are derived from it on every request.
import { Prisma } from "../generated/profile/client.js";
import { dateFormatter, formatUnits, units } from "./eqdkp.js";
import { db } from "./profiles.js";
import type { SnapshotMember } from "./standings.js";

export const PAGE_SIZE = 50;
const DAY = 86_400;

const dkp = (value: unknown) => formatUnits(units(String(value ?? "0")));
const total = (values: { value: unknown }[]) =>
  formatUnits(values.reduce((sum, row) => sum + units(String(row.value)), 0n));

interface PoolRaids {
  poolId: number;
  earned: unknown;
  d30: bigint;
  d60: bigint;
  d90: bigint;
  attended: bigint;
  firstRaid: number | null;
  lastRaid: number;
}

/** Raid totals per pool, or for one pool. A raid counts once however many of its characters attended. */
function poolRaids(now: number, poolId?: number) {
  const counted = Prisma.sql`COALESCE(e.noAttendance, 0) = 0 AND r.raidedAt <= ${now}`;
  const within = (days: number) =>
    Prisma.sql`COUNT(DISTINCT CASE WHEN ${counted} AND r.raidedAt > ${now - days * DAY} THEN r.id END)`;
  return db.$queryRaw<PoolRaids[]>`
    SELECT c.poolId, SUM(r.value) AS earned, ${within(30)} AS d30, ${within(60)} AS d60, ${within(90)} AS d90,
      COUNT(DISTINCT CASE WHEN ${counted} THEN r.id END) AS attended,
      MIN(CASE WHEN ${counted} THEN r.raidedAt END) AS firstRaid, MAX(r.raidedAt) AS lastRaid
    FROM RaidAttendee a
    JOIN RosterCharacter c ON c.id = a.characterId
    JOIN Raid r ON r.id = a.raidId
    LEFT JOIN RaidEvent e ON e.id = r.eventId
    ${poolId === undefined ? Prisma.empty : Prisma.sql`WHERE c.poolId = ${poolId}`}
    GROUP BY c.poolId`;
}

/** Dates of every raid that counts toward attendance, oldest first. */
async function countingRaids(now: number): Promise<number[]> {
  const rows = await db.$queryRaw<{ raidedAt: number }[]>`
    SELECT r.raidedAt FROM Raid r LEFT JOIN RaidEvent e ON e.id = r.eventId
    WHERE COALESCE(e.noAttendance, 0) = 0 AND r.raidedAt <= ${now} ORDER BY r.raidedAt`;
  return rows.map((row) => Number(row.raidedAt));
}

const countSince = (dates: number[], after: number) => dates.filter((date) => date > after).length;

const attendance = (attended: number, possible: number) =>
  possible ? `${Math.round((attended / possible) * 100)}% (${attended}/${possible})` : "N/A";

/** Returns null when no history has been imported. */
export async function readHistoryStandings(now = Math.floor(Date.now() / 1000)) {
  const characters = await db.rosterCharacter.findMany();
  if (!characters.length) return null;
  const [raids, items, adjustments, dates] = await Promise.all([
    poolRaids(now),
    db.lootItem.findMany({
      orderBy: [{ awardedAt: "asc" }, { id: "asc" }],
      select: { name: true, characterId: true, value: true, awardedAt: true },
    }),
    db.dkpAdjustment.findMany({ select: { characterId: true, value: true } }),
    countingRaids(now),
  ]);

  const date = dateFormatter();
  const poolOf = new Map(characters.map((c) => [c.id, c.poolId]));
  const balance = new Map<number, bigint>();
  const add = (pool: number, amount: bigint) => balance.set(pool, (balance.get(pool) ?? 0n) + amount);
  const raidsByPool = new Map(raids.map((row) => [row.poolId, row]));
  for (const row of raids) add(row.poolId, units(String(row.earned)));
  const lastItem = new Map<number, (typeof items)[number]>();
  for (const item of items) {
    const pool = poolOf.get(item.characterId);
    if (pool === undefined) continue;
    add(pool, -units(String(item.value)));
    lastItem.set(pool, item);
  }
  for (const adjustment of adjustments) {
    const pool = poolOf.get(adjustment.characterId);
    if (pool !== undefined) add(pool, units(String(adjustment.value)));
  }

  const recent = countSince(dates, now - 30 * DAY);
  // A main can itself point at another main; EQdkp still gives its followers their own row.
  const poolIds = new Set(characters.map((c) => c.poolId));
  const members: SnapshotMember[] = characters
    .filter((c) => poolIds.has(c.id))
    .sort((a, b) => {
      const difference = (balance.get(b.id) ?? 0n) - (balance.get(a.id) ?? 0n);
      return difference > 0n ? 1 : difference < 0n ? -1 : a.name.localeCompare(b.name);
    })
    .map((main) => {
      const pool = characters.filter((c) => c.poolId === main.id);
      const alts = pool.filter((c) => c.id !== main.id).map((c) => c.name);
      const attended = Number(raidsByPool.get(main.id)?.d30 ?? 0);
      const raid = raidsByPool.get(main.id);
      const item = lastItem.get(main.id);
      return {
        id: main.id,
        name: main.name,
        dkp: formatUnits(balance.get(main.id) ?? 0n),
        attendance: attendance(attended, recent),
        attendancePercent: recent ? Math.round((attended / recent) * 100) : null,
        rank: main.guildRank ?? undefined,
        className: main.className ?? undefined,
        lastRaid: raid ? date(Number(raid.lastRaid)) : undefined,
        lastItem: item?.name,
        lastItemDate: item ? date(item.awardedAt) : undefined,
        type: "Main",
        alts: alts.length ? alts : undefined,
        inactive: pool.every((c) => !c.active) || undefined,
      };
    });
  const newest = dates.at(-1) ?? now;
  return { members, updatedAt: new Date(newest * 1000).toISOString() };
}

interface ItemRow {
  id: number;
  name: string;
  value: unknown;
  awardedAt: number;
  raidId: number | null;
  buyer: string;
}

const itemColumns = Prisma.sql`SELECT i.id, i.name, i.value, i.awardedAt, i.raidId, c.name AS buyer
  FROM LootItem i JOIN RosterCharacter c ON c.id = i.characterId`;
const toItem = (row: ItemRow) => ({ ...row, value: dkp(row.value) });

interface AdjustmentRow {
  id: number;
  value: unknown;
  reason: string | null;
  adjustedAt: number;
  character: string;
}

const adjustmentColumns = Prisma.sql`SELECT a.id, a.value, a.reason, a.adjustedAt, c.name AS \`character\`
  FROM DkpAdjustment a JOIN RosterCharacter c ON c.id = a.characterId`;
const toAdjustment = (row: AdjustmentRow) => ({ ...row, value: dkp(row.value) });

interface RaidRow {
  id: number;
  eventId: number;
  event: string | null;
  note: string | null;
  value: unknown;
  raidedAt: number;
  attendees: bigint;
  items: bigint;
}

const raidColumns = Prisma.sql`SELECT r.id, r.eventId, e.name AS event, r.note, r.value, r.raidedAt,
  (SELECT COUNT(*) FROM RaidAttendee a WHERE a.raidId = r.id) AS attendees,
  (SELECT COUNT(*) FROM LootItem i WHERE i.raidId = r.id) AS items
  FROM Raid r LEFT JOIN RaidEvent e ON e.id = r.eventId`;
const toRaid = (row: RaidRow) =>
  ({ ...row, value: dkp(row.value), attendees: Number(row.attendees), items: Number(row.items) });

const skip = (page: number) => (page - 1) * PAGE_SIZE;

export async function listRaids(page: number, eventId?: number) {
  const where = eventId === undefined ? Prisma.empty : Prisma.sql`WHERE r.eventId = ${eventId}`;
  const [rows, count, event] = await Promise.all([
    db.$queryRaw<RaidRow[]>`${raidColumns} ${where}
      ORDER BY r.raidedAt DESC, r.id DESC LIMIT ${PAGE_SIZE} OFFSET ${skip(page)}`,
    db.raid.count({ where: { eventId } }),
    eventId === undefined ? null : db.raidEvent.findUnique({ where: { id: eventId }, select: { name: true } }),
  ]);
  return { raids: rows.map(toRaid), total: count, pageSize: PAGE_SIZE, event: event?.name ?? null };
}

export async function getRaid(id: number) {
  const [raid] = await db.$queryRaw<RaidRow[]>`${raidColumns} WHERE r.id = ${id}`;
  if (!raid) return null;
  const [attendees, items, adjustments] = await Promise.all([
    db.$queryRaw<{ name: string; className: string | null }[]>`
      SELECT c.name, c.className FROM RaidAttendee a JOIN RosterCharacter c ON c.id = a.characterId
      WHERE a.raidId = ${id} ORDER BY c.name`,
    db.$queryRaw<ItemRow[]>`${itemColumns} WHERE i.raidId = ${id} ORDER BY i.id`,
    db.$queryRaw<AdjustmentRow[]>`${adjustmentColumns} WHERE a.raidId = ${id} ORDER BY a.id`,
  ]);
  return { raid: toRaid(raid), attendees, items: items.map(toItem), adjustments: adjustments.map(toAdjustment) };
}

/** Searches item or buyer names, newest first. */
export async function listItems(page: number, search: string) {
  const like = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
  const where = search ? Prisma.sql`WHERE i.name LIKE ${like} OR c.name LIKE ${like}` : Prisma.empty;
  const [rows, [{ count }]] = await Promise.all([
    db.$queryRaw<ItemRow[]>`${itemColumns} ${where}
      ORDER BY i.awardedAt DESC, i.id DESC LIMIT ${PAGE_SIZE} OFFSET ${skip(page)}`,
    db.$queryRaw<{ count: bigint }[]>`
      SELECT COUNT(*) AS count FROM LootItem i JOIN RosterCharacter c ON c.id = i.characterId ${where}`,
  ]);
  return { items: rows.map(toItem), total: Number(count), pageSize: PAGE_SIZE };
}

export async function listEvents() {
  const rows = await db.$queryRaw<
    { id: number; name: string; value: unknown; noAttendance: number; raids: bigint; lastRaid: number | null }[]
  >`SELECT e.id, e.name, e.value, e.noAttendance, COUNT(r.id) AS raids, MAX(r.raidedAt) AS lastRaid
    FROM RaidEvent e LEFT JOIN Raid r ON r.eventId = e.id GROUP BY e.id ORDER BY e.name`;
  return {
    events: rows.map((row) => ({
      ...row, value: dkp(row.value), noAttendance: Boolean(row.noAttendance), raids: Number(row.raids),
    })),
  };
}

/** History for the pool containing this character; raids are paged. */
export async function getCharacterHistory(name: string, page: number, now = Math.floor(Date.now() / 1000)) {
  const character = await db.rosterCharacter.findFirst({ where: { name } });
  if (!character) return null;
  const { poolId } = character;
  const inPool = Prisma.sql`c.poolId = ${poolId}`;
  const attendedBy = Prisma.sql`r.id IN (SELECT a.raidId FROM RaidAttendee a
    JOIN RosterCharacter c ON c.id = a.characterId WHERE ${inPool})`;
  const [[summary], dates, raids, [{ count }], items, adjustments] = await Promise.all([
    poolRaids(now, poolId),
    countingRaids(now),
    db.$queryRaw<RaidRow[]>`${raidColumns} WHERE ${attendedBy}
      ORDER BY r.raidedAt DESC, r.id DESC LIMIT ${PAGE_SIZE} OFFSET ${skip(page)}`,
    db.$queryRaw<{ count: bigint }[]>`SELECT COUNT(*) AS count FROM Raid r WHERE ${attendedBy}`,
    db.$queryRaw<ItemRow[]>`${itemColumns} WHERE ${inPool} ORDER BY i.awardedAt DESC, i.id DESC`,
    db.$queryRaw<AdjustmentRow[]>`${adjustmentColumns} WHERE ${inPool} ORDER BY a.adjustedAt DESC, a.id DESC`,
  ]);

  const windows = [30, 60, 90].map((days) => ({
    label: `${days} days`,
    value: attendance(
      Number(summary?.[`d${days}` as "d30" | "d60" | "d90"] ?? 0),
      countSince(dates, now - days * DAY),
    ),
  }));
  windows.push({
    label: "Since first raid",
    value: attendance(
      Number(summary?.attended ?? 0),
      summary?.firstRaid == null ? 0 : countSince(dates, Number(summary.firstRaid) - 1),
    ),
  });
  return {
    totals: { earned: dkp(summary?.earned), spent: total(items), adjusted: total(adjustments) },
    attendance: windows,
    raids: raids.map(toRaid),
    raidTotal: Number(count),
    pageSize: PAGE_SIZE,
    items: items.map(toItem),
    adjustments: adjustments.map(toAdjustment),
  };
}
