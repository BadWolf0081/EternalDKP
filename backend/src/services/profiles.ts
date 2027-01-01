import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import config from "../config.js";
import { Prisma, PrismaClient } from "../generated/profile/client.js";
import { loadRoster, releaseHeldDkp } from "./roster.js";

export interface Profile {
  mainCharacter: string | null;
  alts: string[];
  pendingMain: string | null;
  /** Alts waiting for an admin because they already have their own DKP or are officer characters. */
  pendingAlts: string[];
  /** An officer character waiting for an admin to confirm it as this member's main. */
  pendingOfficerMain: string | null;
}

export class ProfileError extends Error {}

const url = new URL(config.getDatabaseUrl());
export const db = new PrismaClient({
  adapter: new PrismaMariaDb({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    connectionLimit: 5,
  }),
});

const key = (name: string) => name.toLowerCase();
const isDuplicate = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

// Serializable so a profile save and an approval cannot overwrite each other.
const transaction = <T>(work: (tx: Prisma.TransactionClient) => Promise<T>) =>
  db.$transaction(work, { isolationLevel: "Serializable" });

async function store(tx: Prisma.TransactionClient, discordId: string, mainCharacter: string, alts: string[]) {
  const data = { mainCharacter, alts: JSON.stringify(alts) };
  await tx.characterProfile.upsert({ where: { discordId }, create: { discordId, ...data }, update: data });
  await tx.characterProfileRevision.create({ data: { discordId, ...data } });
  await tx.discordUser.updateMany({
    where: { discordId },
    data: { mainCharacter: mainCharacter || null, alts: alts.join(", ") || null },
  });
}

/** True when any character in this imported pool has attendance, loot or adjustments. */
async function hasHistory(tx: Prisma.TransactionClient, poolId: number) {
  const ids = (await tx.rosterCharacter.findMany({ where: { poolId }, select: { id: true } })).map((c) => c.id);
  const where = { characterId: { in: ids } };
  return Boolean(await tx.raidAttendee.findFirst({ where }) ?? await tx.lootItem.findFirst({ where })
    ?? await tx.dkpAdjustment.findFirst({ where }));
}

/**
 * Alts sharing the main's pool, such as ones set on the old site, that the profile does not
 * list yet. Names another member holds are left alone.
 */
async function missingAlts(client: Prisma.TransactionClient, discordId: string) {
  const profile = await client.characterProfile.findUnique({ where: { discordId } });
  if (!profile?.mainCharacter) return null;
  const roster = await loadRoster(client);
  const main = roster.find(profile.mainCharacter);
  if (!main) return null;
  const alts: string[] = JSON.parse(profile.alts);
  const listed = new Set([profile.mainCharacter, ...alts].map(key));
  const candidates = roster.groups.get(roster.groupOf(main))!
    .filter((c) => c.status !== "REJECTED" && !listed.has(key(c.name)))
    .map((c) => c.name);
  if (!candidates.length) return null;
  const held = await client.characterClaim.findMany({
    where: { nameKey: { in: candidates.map(key) }, discordId: { not: discordId } },
  });
  const taken = new Set(held.map((claim) => claim.nameKey));
  const added = candidates.filter((name) => !taken.has(key(name)));
  return added.length ? { main: profile.mainCharacter, alts, added } : null;
}

async function addPoolAlts(discordId: string): Promise<void> {
  if (!(await missingAlts(db, discordId))) return;
  try {
    await transaction(async (tx) => {
      const missing = await missingAlts(tx, discordId);
      if (!missing) return;
      await tx.characterClaim.createMany({
        data: missing.added.map((name) => ({ nameKey: key(name), discordId })), skipDuplicates: true,
      });
      await store(tx, discordId, missing.main, [...missing.alts, ...missing.added]);
    });
  } catch (error) {
    // The profile still loads; the next visit tries again.
    console.error("Adding pool alts failed:", error instanceof Error ? error.message : error);
  }
}

/** Gives an alt its own pool again when it was tied to a still-linked character by the old site. */
async function splitImported(tx: Prisma.TransactionClient, name: string, stillLinked: string[]) {
  const roster = await loadRoster(tx);
  const alt = roster.find(name);
  const kept = alt && stillLinked.map((linked) => roster.find(linked)).find((c) => c?.poolId === alt.poolId);
  if (!alt || !kept) return;
  if (alt.poolId !== alt.id) {
    await tx.rosterCharacter.update({ where: { id: alt.id }, data: { poolId: alt.id } });
  } else {
    await tx.rosterCharacter.updateMany({ where: { poolId: alt.id, id: { not: alt.id } }, data: { poolId: kept.id } });
  }
}

/**
 * True for a character in an officer's pool that this member has not already been confirmed for.
 * Ranks come from the imported roster; the defaults apply until an admin changes them.
 */
async function officerCheck(tx: Prisma.TransactionClient, roster: Awaited<ReturnType<typeof loadRoster>>,
  linked: string[]) {
  const rows = await tx.rankRole.findMany();
  const ranks = new Set(["officer", "junior"].map((level) => key(rows.find((row) => row.level === level)?.rankName
    ?? (level === "officer" ? "Officer" : "Junior Officer"))));
  const confirmed = new Set(linked.map((name) => roster.find(name)?.poolId));
  return (name: string) => {
    const character = roster.find(name);
    return Boolean(character) && !confirmed.has(character!.poolId) && roster.characters
      .some((c) => c.poolId === character!.poolId && ranks.has(key(c.guildRank ?? "")));
  };
}

/**
 * Links characters. The main is fixed after the first save; only an approval changes it.
 * An alt that already has its own DKP, or any officer character, waits for an admin.
 */
async function link(tx: Prisma.TransactionClient, discordId: string, mainCharacter: string, alts: string[],
  displayName: string, trusted: boolean, confirmedMain?: string): Promise<void> {
  const existing = await tx.characterProfile.findUnique({ where: { discordId } });
  if (existing?.mainCharacter && key(existing.mainCharacter) !== key(mainCharacter)) {
    throw new ProfileError("Changing your main requires admin approval.");
  }
  const roster = await loadRoster(tx);
  const main = roster.find(mainCharacter);
  const owner = main && main.poolId !== main.id ? roster.byId.get(main.poolId) : undefined;
  if (!existing?.mainCharacter && owner) {
    throw new ProfileError(
      `${main!.name} is listed as an alt of ${owner.name}. Link ${owner.name} as your main, then request a change.`,
    );
  }

  const current = JSON.parse(existing?.alts ?? "[]") as string[];
  const already = [...(existing?.mainCharacter ? [existing.mainCharacter, ...current] : []),
    ...(confirmedMain ? [confirmedMain] : [])];
  const officer = await officerCheck(tx, roster, already);

  // A new submission replaces an officer main still waiting for confirmation.
  await tx.altLinkRequest.updateMany({
    where: { discordId, status: "PENDING", asMain: true }, data: { status: "CANCELLED", pendingKey: null },
  });
  if (!existing?.mainCharacter && !trusted && officer(mainCharacter)) {
    if (await tx.characterClaim.findFirst({ where: { nameKey: key(mainCharacter), discordId: { not: discordId } } })) {
      throw new ProfileError("One of those characters is linked to another member.");
    }
    await tx.altLinkRequest.create({
      data: {
        discordId, displayName, characterName: main!.name, pendingKey: key(mainCharacter),
        rankClaim: true, asMain: true, otherAlts: JSON.stringify(alts),
      },
    });
    return;
  }

  const linked = new Set(current.map(key));
  const immediate: string[] = [];
  const waiting: { name: string; rankClaim: boolean }[] = [];
  for (const name of alts) {
    const alt = roster.find(name);
    const separate = alt && !linked.has(key(name)) && alt.poolId !== main?.poolId && alt.poolId !== main?.id;
    if (!trusted && !linked.has(key(name)) && officer(name) && alt!.poolId !== main?.poolId) {
      waiting.push({ name: alt!.name, rankClaim: true });
    } else if (separate && await hasHistory(tx, alt.poolId)) waiting.push({ name: alt.name, rankClaim: false });
    else immediate.push(name);
  }

  const open = await tx.altLinkRequest.findMany({ where: { discordId, status: "PENDING" } });
  const requested = new Set(open.map((request) => key(request.characterName)));
  for (const { name, rankClaim } of waiting.filter((w) => !requested.has(key(w.name)))) {
    await tx.altLinkRequest.create({
      data: { discordId, displayName, characterName: name, pendingKey: key(name), rankClaim },
    });
  }

  await tx.characterClaim.deleteMany({ where: { discordId } });
  const claims = new Set([mainCharacter, ...immediate, ...waiting.map((w) => w.name), ...requested].map(key));
  await tx.characterClaim.createMany({ data: [...claims].map((nameKey) => ({ nameKey, discordId })) });
  await store(tx, discordId, mainCharacter, immediate);
  await tx.mainChangeRequest.updateMany({
    where: { pendingKey: discordId, toMain: { notIn: immediate } },
    data: { status: "CANCELLED", pendingKey: null },
  });
}

const profiles = {
  async get(discordId: string): Promise<Profile> {
    await addPoolAlts(discordId);
    const [profile, pending, requests] = await Promise.all([
      db.characterProfile.findUnique({ where: { discordId } }),
      db.mainChangeRequest.findUnique({ where: { pendingKey: discordId } }),
      db.altLinkRequest.findMany({ where: { discordId, status: "PENDING" }, orderBy: { requestedAt: "asc" } }),
    ]);
    return {
      // An empty main means an admin unlinked everything; the row stays for its history.
      mainCharacter: profile?.mainCharacter || null,
      alts: profile ? JSON.parse(profile.alts) : [],
      pendingMain: pending?.toMain ?? null,
      pendingAlts: requests.filter((request) => !request.asMain).map((request) => request.characterName),
      pendingOfficerMain: requests.find((request) => request.asMain)?.characterName ?? null,
    };
  },

  /** `trusted` is set for admins, whose own officer characters need no confirmation. */
  async save(discordId: string, mainCharacter: string, alts: string[], displayName = discordId,
    trusted = false): Promise<void> {
    const unique = [...new Map(alts.map((alt) => [key(alt), alt])).values()]
      .filter((alt) => key(alt) !== key(mainCharacter));
    try {
      await transaction((tx) => link(tx, discordId, mainCharacter, unique, displayName, trusted));
    } catch (error) {
      if (isDuplicate(error)) throw new ProfileError("One of those characters is linked to another member.");
      throw error;
    }
  },

  async listAltRequests() {
    const requests = await db.altLinkRequest.findMany({
      where: { status: "PENDING" },
      orderBy: { requestedAt: "asc" },
      select: { id: true, discordId: true, displayName: true, characterName: true, rankClaim: true, asMain: true },
    });
    const mains = await db.characterProfile.findMany({
      where: { discordId: { in: requests.map((request) => request.discordId) } },
      select: { discordId: true, mainCharacter: true },
    });
    const mainOf = new Map(mains.map((profile) => [profile.discordId, profile.mainCharacter]));
    return requests.map((request) => ({ ...request, mainCharacter: mainOf.get(request.discordId) ?? "" }));
  },

  async decideAlt(id: string, adminId: string, approve: boolean, isAdmin = false): Promise<void> {
    try {
      await transaction(async (tx) => {
        const request = await tx.altLinkRequest.findUnique({ where: { id } });
        if (request?.status !== "PENDING") throw new ProfileError("That request is no longer pending.");
        if (request.rankClaim && !isAdmin) throw new ProfileError("Only an admin can verify an officer character.");
        await tx.altLinkRequest.update({
          where: { id },
          data: { status: approve ? "APPROVED" : "REJECTED", decidedBy: adminId, decidedAt: new Date(), pendingKey: null },
        });
        const { discordId, characterName, displayName } = request;
        if (!approve) {
          await tx.characterClaim.deleteMany({ where: { discordId, nameKey: key(characterName) } });
          return;
        }
        const profile = await tx.characterProfile.findUnique({ where: { discordId } });
        if (request.asMain) {
          if (profile?.mainCharacter) throw new ProfileError("That member has linked another main since asking.");
          await link(tx, discordId, characterName, JSON.parse(request.otherAlts ?? "[]"), displayName, false,
            characterName);
          return;
        }
        if (!profile) throw new ProfileError("That member no longer has a main.");
        await store(tx, discordId, profile.mainCharacter, [...JSON.parse(profile.alts), characterName]);
        const alt = (await loadRoster(tx)).find(characterName);
        if (alt) {
          await tx.rosterCharacter.update({ where: { id: alt.id }, data: { status: "ACTIVE", active: true } });
          await releaseHeldDkp(tx, alt.id, profile.mainCharacter, adminId);
        }
      });
    } catch (error) {
      if (isDuplicate(error)) throw new ProfileError("One of those characters is linked to another member.");
      throw error;
    }
  },

  async requestMainChange(discordId: string, displayName: string, toMain: string): Promise<void> {
    try {
      await transaction(async (tx) => {
        const profile = await tx.characterProfile.findUnique({ where: { discordId } });
        const alt = (JSON.parse(profile?.alts ?? "[]") as string[]).find((name) => key(name) === key(toMain));
        if (!profile || !alt) throw new ProfileError("Your new main must be one of your linked alts.");
        await tx.mainChangeRequest.create({
          data: { discordId, displayName, fromMain: profile.mainCharacter, toMain: alt, pendingKey: discordId },
        });
      });
    } catch (error) {
      if (isDuplicate(error)) throw new ProfileError("You already have a request waiting for an admin.");
      throw error;
    }
  },

  async withdrawMainChange(discordId: string): Promise<void> {
    const { count } = await db.mainChangeRequest.updateMany({
      where: { pendingKey: discordId },
      data: { status: "CANCELLED", pendingKey: null },
    });
    if (count !== 1) throw new ProfileError("That request is no longer pending.");
  },

  listPending() {
    return db.mainChangeRequest.findMany({
      where: { status: "PENDING" },
      orderBy: { requestedAt: "asc" },
      select: { id: true, displayName: true, fromMain: true, toMain: true, requestedAt: true },
    });
  },

  async decide(id: string, adminId: string, approve: boolean): Promise<void> {
    await transaction(async (tx) => {
      const { count } = await tx.mainChangeRequest.updateMany({
        where: { id, status: "PENDING" },
        data: {
          status: approve ? "APPROVED" : "REJECTED",
          decidedBy: adminId,
          decidedAt: new Date(),
          pendingKey: null,
        },
      });
      if (count !== 1) throw new ProfileError("That request is no longer pending.");
      if (!approve) return;
      const request = await tx.mainChangeRequest.findUniqueOrThrow({ where: { id } });
      const profile = await tx.characterProfile.findUniqueOrThrow({ where: { discordId: request.discordId } });
      const alts = (JSON.parse(profile.alts) as string[]).filter((name) => key(name) !== key(request.toMain));
      await store(tx, request.discordId, request.toMain, [...alts, profile.mainCharacter]);
    });
  },

  /** Members who currently have characters linked. */
  async listLinked() {
    const rows = await db.characterProfile.findMany({ where: { mainCharacter: { not: "" } } });
    const users = await db.discordUser.findMany({
      where: { discordId: { in: rows.map((row) => row.discordId) } },
      select: { discordId: true, displayName: true },
    });
    const names = new Map(users.map((user) => [user.discordId, user.displayName]));
    return rows
      .map((row) => ({
        discordId: row.discordId,
        displayName: names.get(row.discordId) ?? row.discordId,
        mainCharacter: row.mainCharacter,
        alts: JSON.parse(row.alts) as string[],
      }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  },

  /** Removes an alt, or every link when the name is the main, so it can be claimed again. */
  async unlink(discordId: string, name: string, adminId: string): Promise<void> {
    await transaction(async (tx) => {
      const profile = await tx.characterProfile.findUnique({ where: { discordId } });
      const main = profile?.mainCharacter ?? "";
      const alts: string[] = JSON.parse(profile?.alts ?? "[]");
      const found = [main, ...alts].find((linked) => linked && key(linked) === key(name));
      if (!found) throw new ProfileError("That character is not linked to this member.");
      const wasMain = found === main;
      const removed = wasMain ? [main, ...alts] : [found];

      await tx.characterClaim.deleteMany({ where: { discordId, nameKey: { in: removed.map(key) } } });
      if (wasMain) {
        await tx.characterClaim.deleteMany({ where: { discordId } });
        await tx.altLinkRequest.updateMany({
          where: { discordId, status: "PENDING" },
          data: { status: "CANCELLED", pendingKey: null },
        });
      }
      await tx.characterUnlink.createMany({
        data: removed.map((characterName) => ({ discordId, characterName, unlinkedBy: adminId })),
      });
      await store(tx, discordId, wasMain ? "" : main, wasMain ? [] : alts.filter((alt) => alt !== found));
      if (!wasMain) await splitImported(tx, found, [main, ...alts.filter((alt) => alt !== found)]);
      await tx.mainChangeRequest.updateMany({
        where: { pendingKey: discordId, ...(wasMain ? {} : { toMain: found }) },
        data: { status: "CANCELLED", pendingKey: null },
      });
    });
  },

  close() {
    return db.$disconnect();
  },
};

export default profiles;
