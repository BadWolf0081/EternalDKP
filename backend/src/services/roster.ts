// Which characters share a DKP pool: imported main/alt links plus the links members registered here.
import type { Prisma } from "../generated/profile/client.js";

export async function loadRoster(client: Prisma.TransactionClient) {
  const [characters, profiles] = await Promise.all([
    client.rosterCharacter.findMany({ orderBy: { id: "asc" } }),
    client.characterProfile.findMany({ where: { mainCharacter: { not: "" } } }),
  ]);
  type Character = (typeof characters)[number];
  const byId = new Map(characters.map((c) => [c.id, c]));
  const byName = new Map(characters.map((c) => [c.name.toLowerCase(), c]));
  const find = (name: string) => byName.get(name.toLowerCase());

  const parent = new Map<number, number>();
  const root = (pool: number): number => {
    const next = parent.get(pool);
    return next === undefined ? pool : root(next);
  };
  const links = profiles.map((p) => ({
    discordId: p.discordId, main: p.mainCharacter, alts: JSON.parse(p.alts) as string[],
  }));
  for (const link of links) {
    const main = find(link.main);
    if (!main) continue;
    for (const name of link.alts) {
      const alt = find(name);
      if (alt && root(alt.poolId) !== root(main.poolId)) parent.set(root(alt.poolId), root(main.poolId));
    }
  }

  const groupOf = (character: Character) => root(character.poolId);
  const groups = new Map<number, Character[]>();
  for (const character of characters) {
    const group = groupOf(character);
    groups.set(group, [...(groups.get(group) ?? []), character]);
  }
  const chosen = new Map<number, Character>();
  for (const link of links) {
    const main = find(link.main);
    if (main) chosen.set(groupOf(main), main);
  }

  return {
    characters,
    byId,
    find,
    groupOf,
    groups,
    /** The character that represents a pool and receives its raid DKP. */
    mainOf: (group: number) => chosen.get(group) ?? byId.get(group) ?? groups.get(group)![0],
    /** The registration naming this character, if any. */
    linkFor: (name: string) => links.find((link) =>
      [link.main, ...link.alts].some((linked) => linked.toLowerCase() === name.toLowerCase())),
  };
}

/**
 * Pays DKP held while a character was unapproved, for uploaded raids it (or its alts) attended,
 * unless the receiving pool was already paid for that raid.
 */
export async function releaseHeldDkp(
  tx: Prisma.TransactionClient,
  characterId: number,
  targetName: string,
  adminId: string,
): Promise<void> {
  const roster = await loadRoster(tx);
  const character = roster.byId.get(characterId);
  const target = roster.find(targetName);
  if (!character || !target) return;
  const pool = roster.groups.get(roster.groupOf(target))!.map((c) => c.id);
  const own = roster.characters.filter((c) => c.id === characterId || c.poolId === characterId).map((c) => c.id);
  const attended = await tx.raidAttendee.findMany({ where: { characterId: { in: own } } });
  const raids = await tx.raid.findMany({
    where: { id: { in: attended.map((row) => row.raidId) }, createdBy: { not: null } },
  });

  for (const raid of raids) {
    if (raid.value.isZero()) continue;
    const paid = await tx.raidAttendee.count({
      where: {
        raidId: raid.id,
        dkp: { gt: 0 },
        OR: [{ dkpTo: { in: pool } }, { dkpTo: null, characterId: { in: pool } }],
      },
    });
    const released = await tx.dkpAdjustment.count({
      where: { raidId: raid.id, createdBy: { not: null }, characterId: { in: pool } },
    });
    if (paid || released) continue;
    await tx.dkpAdjustment.create({
      data: {
        characterId: target.id,
        raidId: raid.id,
        value: raid.value,
        reason: `Raid DKP released on approval of ${character.name}`,
        adjustedAt: raid.raidedAt,
        createdBy: adminId,
      },
    });
  }
}
