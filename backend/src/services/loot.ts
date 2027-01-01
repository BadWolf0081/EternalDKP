// Loot entered by an admin on a raid. The charge is a loot row; balances are derived from those.
import { formatUnits, units } from "./eqdkp.js";
import { db, ProfileError } from "./profiles.js";
import { loadRoster } from "./roster.js";

export const DISCOUNTS = [0, 35, 65];

/** Names to autocomplete, and each item's last base price, or last paid price if none is on record. */
export async function lootOptions() {
  const [characters, rows] = await Promise.all([
    db.rosterCharacter.findMany({
      where: { status: { not: "REJECTED" } }, select: { name: true }, orderBy: { name: "asc" },
    }),
    db.lootItem.findMany({
      select: { name: true, value: true, basePrice: true }, orderBy: [{ awardedAt: "desc" }, { id: "desc" }],
    }),
  ]);
  const items = new Map<string, { name: string; price: string | null; isBase: boolean }>();
  for (const row of rows) {
    const key = row.name.toLowerCase();
    const item = items.get(key) ?? { name: row.name, price: null, isBase: false };
    items.set(key, item);
    if (row.basePrice && !item.isBase) {
      item.price = formatUnits(units(String(row.basePrice)));
      item.isBase = true;
    } else if (!item.price && row.value.gt(0)) {
      item.price = formatUnits(units(String(row.value)));
    }
  }
  return {
    characters: characters.map((c) => c.name),
    items: [...items.values()].sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export interface LootEntry {
  character: string;
  itemName: string;
  basePrice: string;
  discount: number;
  entryKey: string;
}

export async function addLoot(raidId: number, entry: LootEntry, adminId: string) {
  const base = units(entry.basePrice);
  const value = formatUnits((base * BigInt(100 - entry.discount) + 50n) / 100n);
  return db.$transaction(async (tx) => {
    // The same submission retried returns the entry it already made.
    const retried = await tx.lootItem.findUnique({ where: { entryKey: entry.entryKey } });
    if (retried) return { itemId: retried.id, value: formatUnits(units(String(retried.value))) };

    const raid = await tx.raid.findUnique({ where: { id: raidId } });
    if (!raid) throw new ProfileError("That raid no longer exists.");
    const character = (await loadRoster(tx)).find(entry.character);
    if (!character || character.status === "REJECTED") {
      throw new ProfileError(`${entry.character} is not a known character.`);
    }
    const known = await tx.lootItem.findFirst({ where: { name: entry.itemName }, select: { name: true } });
    const item = await tx.lootItem.create({
      data: {
        name: known?.name ?? entry.itemName,
        characterId: character.id,
        raidId,
        value,
        basePrice: formatUnits(base),
        discount: entry.discount,
        awardedAt: raid.raidedAt,
        createdBy: adminId,
        entryKey: entry.entryKey,
      },
    });
    return { itemId: item.id, value };
  }, { isolationLevel: "Serializable", timeout: 20_000 });
}

/** Removes a loot entry, which returns its DKP, keeping a copy. */
export async function removeLoot(itemId: number, adminId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const item = await tx.lootItem.findUnique({ where: { id: itemId } });
    if (!item) throw new ProfileError("That item has already been removed.");
    await tx.lootRemoval.create({ data: { itemId, removedBy: adminId, snapshot: JSON.stringify(item) } });
    await tx.lootItem.delete({ where: { id: itemId } });
  }, { isolationLevel: "Serializable", timeout: 20_000 });
}
