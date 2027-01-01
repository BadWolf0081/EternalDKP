import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import config from "../config.js";
import { Prisma, PrismaClient } from "../generated/profile/client.js";

export interface Profile {
  mainCharacter: string | null;
  alts: string[];
  pendingMain: string | null;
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

const profiles = {
  async get(discordId: string): Promise<Profile> {
    const [profile, pending] = await Promise.all([
      db.characterProfile.findUnique({ where: { discordId } }),
      db.mainChangeRequest.findUnique({ where: { pendingKey: discordId } }),
    ]);
    return {
      // An empty main means an admin unlinked everything; the row stays for its history.
      mainCharacter: profile?.mainCharacter || null,
      alts: profile ? JSON.parse(profile.alts) : [],
      pendingMain: pending?.toMain ?? null,
    };
  },

  /** Links characters. The main is fixed after the first save; only an approval changes it. */
  async save(discordId: string, mainCharacter: string, alts: string[]): Promise<void> {
    const unique = [...new Map(alts.map((alt) => [key(alt), alt])).values()]
      .filter((alt) => key(alt) !== key(mainCharacter));
    try {
      await transaction(async (tx) => {
        const existing = await tx.characterProfile.findUnique({ where: { discordId } });
        if (existing?.mainCharacter && key(existing.mainCharacter) !== key(mainCharacter)) {
          throw new ProfileError("Changing your main requires admin approval.");
        }
        await tx.characterClaim.deleteMany({ where: { discordId } });
        await tx.characterClaim.createMany({
          data: [mainCharacter, ...unique].map((name) => ({ nameKey: key(name), discordId })),
        });
        await store(tx, discordId, mainCharacter, unique);
        await tx.mainChangeRequest.updateMany({
          where: { pendingKey: discordId, toMain: { notIn: unique } },
          data: { status: "CANCELLED", pendingKey: null },
        });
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
      await tx.characterUnlink.createMany({
        data: removed.map((characterName) => ({ discordId, characterName, unlinkedBy: adminId })),
      });
      await store(tx, discordId, wasMain ? "" : main, wasMain ? [] : alts.filter((alt) => alt !== found));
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
