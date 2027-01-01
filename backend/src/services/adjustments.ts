// DKP adjustments posted by an admin to many members at once. Balances are derived from these rows.
import type { Prisma } from "../generated/profile/client.js";
import { formatUnits, units } from "./eqdkp.js";
import { poolBalances, raidDkp } from "./history.js";
import { db, ProfileError } from "./profiles.js";
import { loadRoster } from "./roster.js";

export interface Adjustment {
  /** Ids of the mains, as listed in the standings. */
  memberIds: number[];
  mode: "amount" | "percent";
  /** Negative removes DKP. */
  value: string;
}

async function plan(client: Prisma.TransactionClient, { memberIds, mode, value }: Adjustment) {
  const roster = await loadRoster(client);
  const balances = poolBalances(
    roster,
    await raidDkp(client),
    await client.lootItem.findMany({ select: { characterId: true, value: true } }),
    await client.dkpAdjustment.findMany({ select: { characterId: true, value: true } }),
  );
  const requested = units(value);
  const size = requested < 0n ? -requested : requested;

  return [...new Set(memberIds)].map((id) => {
    const character = roster.byId.get(id);
    if (!character || character.status === "REJECTED" || roster.mainOf(roster.groupOf(character)).id !== id) {
      throw new ProfileError("The member list has changed. Reload the page and try again.");
    }
    const balance = balances.get(roster.groupOf(character)) ?? 0n;
    let change = requested;
    if (mode === "percent") {
      // A share of nothing, or of a debt, is left alone. Rounded to hundredths, except a full reset.
      let part = 0n;
      if (balance > 0n) part = size === units("100") ? balance : ((balance * size + 50_000_000n) / 100_000_000n) * 100n;
      change = requested < 0n ? -part : part;
    }
    return { id, name: character.name, balance, change };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

export async function previewAdjustment(adjustment: Adjustment) {
  return (await plan(db, adjustment)).map(({ id, name, balance, change }) => ({
    id, name, dkp: formatUnits(balance), change: formatUnits(change), newDkp: formatUnits(balance + change),
  }));
}

export async function postAdjustment(
  adjustment: Adjustment & { reason: string; entryKey: string },
  adminId: string,
): Promise<{ count: number }> {
  return db.$transaction(async (tx) => {
    // The same submission retried reports what it already posted.
    const posted = await tx.dkpAdjustment.count({ where: { batchKey: adjustment.entryKey } });
    if (posted) return { count: posted };

    const rows = (await plan(tx, adjustment)).filter((row) => row.change !== 0n);
    if (!rows.length) throw new ProfileError("None of the selected members would change.");
    const adjustedAt = Math.floor(Date.now() / 1000);
    await tx.dkpAdjustment.createMany({
      data: rows.map((row) => ({
        characterId: row.id,
        value: formatUnits(row.change),
        reason: adjustment.reason,
        adjustedAt,
        createdBy: adminId,
        batchKey: adjustment.entryKey,
      })),
    });
    return { count: rows.length };
  }, { isolationLevel: "Serializable", timeout: 30_000 });
}
