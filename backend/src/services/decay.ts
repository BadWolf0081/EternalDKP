// Inactivity decay. Each charge is posted as an ordinary adjustment, so history is never recalculated.
import type { Prisma } from "../generated/profile/client.js";
import { formatUnits, units } from "./eqdkp.js";
import { poolBalances, raidDkp } from "./history.js";
import { db } from "./profiles.js";
import { loadRoster } from "./roster.js";

export interface DecaySettings {
  enabled: boolean;
  /** Days without attending a raid before decay starts. */
  graceDays: number;
  amount: string;
  intervalDays: number;
}

const DAY = 86_400;
const DECAY = "decay";

export async function getDecay(client: Prisma.TransactionClient = db): Promise<DecaySettings> {
  const row = await client.decaySetting.findUnique({ where: { id: 1 } });
  if (!row) return { enabled: false, graceDays: 90, amount: "20.00", intervalDays: 7 };
  const { enabled, graceDays, intervalDays } = row;
  return { enabled, graceDays, intervalDays, amount: formatUnits(units(String(row.amount))) };
}

/** The charges owed now: at most one per member for each interval, and never below zero. */
async function due(client: Prisma.TransactionClient, settings: DecaySettings, now: number) {
  const roster = await loadRoster(client);
  const adjustments = await client.dkpAdjustment.findMany({
    select: { characterId: true, value: true, adjustedAt: true, createdBy: true },
  });
  const balances = poolBalances(
    roster,
    await raidDkp(client),
    await client.lootItem.findMany({ select: { characterId: true, value: true } }),
    adjustments,
  );
  const attended = await client.$queryRaw<{ poolId: number; lastRaid: number }[]>`
    SELECT c.poolId, MAX(r.raidedAt) AS lastRaid FROM RaidAttendee a
    JOIN RosterCharacter c ON c.id = a.characterId JOIN Raid r ON r.id = a.raidId
    GROUP BY c.poolId`;
  const lastRaid = new Map(attended.map((row) => [Number(row.poolId), Number(row.lastRaid)]));
  const lastDecay = new Map<number, number>();
  for (const row of adjustments) {
    const character = row.createdBy === DECAY ? roster.byId.get(row.characterId) : undefined;
    if (!character) continue;
    const group = roster.groupOf(character);
    lastDecay.set(group, Math.max(lastDecay.get(group) ?? 0, row.adjustedAt));
  }

  // Whole days, so a check that runs a little late does not push every later charge back.
  const daysSince = (then: number) => Math.floor(now / DAY) - Math.floor(then / DAY);
  const amount = units(settings.amount);
  return [...roster.groups].flatMap(([group, pool]) => {
    const main = roster.mainOf(group);
    const balance = balances.get(group) ?? 0n;
    const raided = Math.max(0, ...pool.map((c) => lastRaid.get(c.poolId) ?? 0));
    const decayed = lastDecay.get(group);
    if (main.status === "REJECTED" || balance <= 0n || !raided || now - raided < settings.graceDays * DAY
      || (decayed !== undefined && daysSince(decayed) < settings.intervalDays)) {
      return [];
    }
    return [{ characterId: main.id, value: -(balance < amount ? balance : amount) }];
  });
}

/** How many members these settings would charge straight away. */
export async function previewDecay(settings: DecaySettings, now = Math.floor(Date.now() / 1000)) {
  return { count: (await due(db, settings, now)).length };
}

/** Posts whatever is owed under the saved settings. Safe to run as often as wanted. */
export async function runDecay(now = Math.floor(Date.now() / 1000)): Promise<number> {
  return db.$transaction(async (tx) => {
    const settings = await getDecay(tx);
    if (!settings.enabled) return 0;
    const rows = await due(tx, settings, now);
    if (rows.length) {
      await tx.dkpAdjustment.createMany({
        data: rows.map((row) => ({
          characterId: row.characterId,
          value: formatUnits(row.value),
          reason: "Inactivity decay",
          adjustedAt: now,
          createdBy: DECAY,
        })),
      });
    }
    return rows.length;
  }, { isolationLevel: "Serializable", timeout: 30_000 });
}

export async function saveDecay(settings: DecaySettings, adminId: string, now?: number) {
  const row = { ...settings, updatedBy: adminId };
  await db.decaySetting.upsert({ where: { id: 1 }, create: { id: 1, ...row }, update: row });
  return { count: await runDecay(now) };
}

export function scheduleDecay() {
  const run = () => runDecay().then(
    (count) => { if (count) console.log(`DKP decay charged ${count} member(s).`); },
    (error) => console.error("DKP decay failed:", error instanceof Error ? error.message : error),
  );
  void run();
  setInterval(run, 3_600_000).unref();
}
