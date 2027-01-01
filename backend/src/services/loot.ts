// Loot entered by an admin on a raid. The charge is a loot row; balances are derived from those.
import { formatUnits, units } from "./eqdkp.js";
import { db, ProfileError } from "./profiles.js";
import { loadRoster } from "./roster.js";

export const DISCOUNTS = [0, 35, 65];

/** Names to autocomplete, and each item's last base price, or last paid price if none is on record. */
export async function lootOptions() {
  const [roster, rows] = await Promise.all([
    loadRoster(db),
    db.lootItem.findMany({
      select: { name: true, value: true, basePrice: true }, orderBy: [{ awardedAt: "desc" }, { id: "desc" }],
    }),
  ]);
  const characters = roster.characters.filter((c) => c.status !== "REJECTED")
    .sort((a, b) => a.name.localeCompare(b.name));
  // Alts by name, with the main whose pool they spend from.
  const owners: Record<string, string> = {};
  for (const character of characters) {
    const main = roster.mainOf(roster.groupOf(character));
    if (main.id !== character.id) owners[character.name] = main.name;
  }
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
    owners,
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
    if (retried) {
      if (retried.raidId !== raidId) throw new ProfileError("That drop is already charged on another raid.");
      return { itemId: retried.id, value: formatUnits(units(String(retried.value))) };
    }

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

interface Snapshot {
  id: number;
  name: string;
  characterId: number;
  raidId: number | null;
  value: string;
  awardedAt: number;
  basePrice: string | null;
  discount: number | null;
  createdBy: string | null;
  entryKey: string | null;
}

/** Removals not yet undone for the pool containing this character. */
export async function listRemovedLoot(name: string) {
  const roster = await loadRoster(db);
  const character = roster.find(name);
  if (!character) return [];
  const poolIds = new Set(roster.groups.get(roster.groupOf(character))!.map((c) => c.poolId));
  const removals = (await db.lootRemoval.findMany({ where: { restoredAt: null } }))
    .map((row) => ({ ...row, item: JSON.parse(row.snapshot) as Snapshot }))
    .filter((row) => poolIds.has(roster.byId.get(row.item.characterId)?.poolId ?? -1));
  const admins = await db.discordUser.findMany({
    where: { discordId: { in: removals.map((row) => row.removedBy) } },
    select: { discordId: true, displayName: true },
  });
  return removals.map(({ item, removedAt, removedBy }) => ({
    id: item.id,
    name: item.name,
    value: formatUnits(units(item.value)),
    awardedAt: item.awardedAt,
    raidId: item.raidId,
    buyer: roster.byId.get(item.characterId)!.name,
    removedAt: Math.floor(removedAt.getTime() / 1000),
    removedBy: admins.find((a) => a.discordId === removedBy)?.displayName ?? removedBy,
  }));
}

/** Undoes a removal: the entry comes back as it was and is charged again. */
export async function restoreLoot(itemId: number, adminId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const removal = await tx.lootRemoval.findFirst({ where: { itemId, restoredAt: null } });
    if (!removal) throw new ProfileError("That removal has already been undone.");
    const item = JSON.parse(removal.snapshot) as Snapshot;
    if (item.raidId && !(await tx.raid.findUnique({ where: { id: item.raidId } }))) {
      throw new ProfileError("The raid for that item has been deleted.");
    }
    await tx.lootItem.create({ data: item });
    await tx.lootRemoval.updateMany({
      where: { itemId, restoredAt: null }, data: { restoredBy: adminId, restoredAt: new Date() },
    });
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
