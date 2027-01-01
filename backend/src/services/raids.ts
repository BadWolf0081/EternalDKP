// Raid dump uploads and approval of characters first seen in one.
import type { Prisma } from "../generated/profile/client.js";
import { db, ProfileError } from "./profiles.js";
import { loadRoster, releaseHeldDkp } from "./roster.js";

export interface DumpLine {
  name: string;
  className: string;
}

const NAME = /^[A-Za-z_]{2,64}$/;

/** Reads `/outputfile raidlist` rows: group, name, level, class and an optional flag, tab-separated. */
export function parseRaidDump(text: string): DumpLine[] {
  const lines = new Map<string, DumpLine>();
  for (const [index, line] of text.replace(/^\uFEFF/, "").split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const [group, name = "", level = "", className = ""] = line.split("\t").map((field) => field.trim());
    if (!/^\d+$/.test(group) || !NAME.test(name) || !/^\d{1,3}$/.test(level) || !/^[A-Za-z ]{3,32}$/.test(className)) {
      throw new ProfileError(`Line ${index + 1} is not a raid dump row.`);
    }
    lines.set(name.toLowerCase(), { name, className });
  }
  if (!lines.size) throw new ProfileError("No characters found in the raid dump.");
  if (lines.size > 200) throw new ProfileError("A raid dump can list at most 200 characters.");
  return [...lines.values()];
}

/** Adds unknown names to the roster. Registered alts need no approval; everyone else unknown does. */
async function addUnknown(tx: Prisma.TransactionClient, lines: DumpLine[]) {
  let roster = await loadRoster(tx);
  const create = async (name: string, className: string, status: "ACTIVE" | "PENDING") => {
    const created = await tx.rosterCharacter.create({ data: { name, className, poolId: 0, status } });
    await tx.rosterCharacter.update({ where: { id: created.id }, data: { poolId: created.id } });
    roster = await loadRoster(tx);
  };
  for (const line of lines) {
    const link = roster.linkFor(line.name);
    const isAlt = Boolean(link) && link!.main.toLowerCase() !== line.name.toLowerCase();
    // A registered alt must never be paid, so its main has to exist even if it missed the raid.
    if (isAlt && !roster.find(link!.main)) {
      const listed = lines.find((other) => other.name.toLowerCase() === link!.main.toLowerCase());
      await create(link!.main, listed?.className ?? "Unknown", "PENDING");
    }
    if (!roster.find(line.name)) await create(line.name, line.className, isAlt ? "ACTIVE" : "PENDING");
  }
  return roster;
}

export type AttendeeStatus = "main" | "alt" | "pending" | "rejected";

/** Decides who gets the raid's DKP: each pool once, to its main, never to a character awaiting approval. */
function award(roster: Awaited<ReturnType<typeof loadRoster>>, lines: DumpLine[]) {
  const attendees = lines.map((line) => {
    const character = roster.find(line.name)!;
    const group = roster.groupOf(character);
    const main = roster.mainOf(group);
    const status: AttendeeStatus = character.status === "REJECTED" || main.status === "REJECTED" ? "rejected"
      : main.status === "PENDING" ? "pending" : character.id === main.id ? "main" : "alt";
    return { character, group, main, status };
  });
  const carriers = new Map<number, number>();
  // A main in the dump carries its own award; otherwise the first of its alts does.
  for (const status of ["main", "alt"] as const) {
    for (const a of attendees) {
      if (a.status === status && !carriers.has(a.group)) carriers.set(a.group, a.character.id);
    }
  }
  return attendees.map((a) => ({ ...a, paid: carriers.get(a.group) === a.character.id }));
}

const ROLLBACK = Symbol("preview");

/** Shows what an upload would do without saving anything. */
export async function previewRaid(dump: string) {
  const lines = parseRaidDump(dump);
  let result: { name: string; className: string; status: AttendeeStatus; main: string; isNew: boolean }[] = [];
  try {
    await db.$transaction(async (tx) => {
      const known = await loadRoster(tx);
      const isNew = new Set(lines.filter((line) => !known.find(line.name)).map((line) => line.name.toLowerCase()));
      result = award(await addUnknown(tx, lines), lines).map((a) => ({
        name: a.character.name,
        className: a.character.className ?? "Unknown",
        status: a.status,
        main: a.main.name,
        isNew: isNew.has(a.character.name.toLowerCase()),
      }));
      throw ROLLBACK;
    }, { timeout: 20_000 });
  } catch (error) {
    if (error !== ROLLBACK) throw error;
  }
  return result;
}

export interface RaidUpload {
  dump: string;
  eventName: string;
  value: string;
  raidedAt: number;
  note: string | null;
  uploadKey: string;
  allowDuplicate: boolean;
}

export async function postRaid(upload: RaidUpload, adminId: string): Promise<number> {
  const lines = parseRaidDump(upload.dump);
  return db.$transaction(async (tx) => {
    // The same submission retried returns the raid it already made.
    const retried = await tx.raid.findUnique({ where: { uploadKey: upload.uploadKey } });
    if (retried) return retried.id;

    const event = await tx.raidEvent.findFirst({ where: { name: upload.eventName } })
      ?? await tx.raidEvent.create({ data: { name: upload.eventName, value: upload.value } });
    const roster = await addUnknown(tx, lines);
    const attendees = award(roster, lines);
    const ids = attendees.map((a) => a.character.id);

    if (!upload.allowDuplicate) {
      const near = await tx.raid.findMany({
        where: { eventId: event.id, raidedAt: { gte: upload.raidedAt - 43_200, lte: upload.raidedAt + 43_200 } },
      });
      for (const raid of near) {
        const rows = await tx.raidAttendee.findMany({ where: { raidId: raid.id } });
        if (rows.length === ids.length && rows.every((row) => ids.includes(row.characterId))) {
          throw new ProfileError(
            "This raid looks already posted: same name and attendees. Tick \"separate raid\" to post it anyway.",
          );
        }
      }
    }

    const raid = await tx.raid.create({
      data: {
        eventId: event.id,
        raidedAt: upload.raidedAt,
        note: upload.note,
        value: upload.value,
        createdBy: adminId,
        uploadKey: upload.uploadKey,
      },
    });
    await tx.raidAttendee.createMany({
      data: attendees.map((a) => ({
        raidId: raid.id,
        characterId: a.character.id,
        dkp: a.paid ? upload.value : "0",
        dkpTo: roster.groupOf(a.main) === a.group ? a.main.id : a.character.id,
      })),
    });
    await tx.rosterCharacter.updateMany({
      where: { id: { in: ids }, status: { not: "REJECTED" } },
      data: { active: true },
    });
    return raid.id;
  }, { isolationLevel: "Serializable", timeout: 20_000 });
}

/**
 * Removes a raid, its attendance and the DKP it paid, keeping a copy. Refused while loot or
 * manual adjustments are recorded on it.
 */
export async function deleteRaid(id: number, adminId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const raid = await tx.raid.findUnique({ where: { id } });
    if (!raid) throw new ProfileError("That raid no longer exists.");
    const items = await tx.lootItem.count({ where: { raidId: id } });
    // Adjustments with createdBy are raid DKP released on approval, so they go with the raid.
    const manual = await tx.dkpAdjustment.count({ where: { raidId: id, createdBy: null } });
    if (items || manual) {
      throw new ProfileError("This raid has loot or adjustments recorded on it, so it cannot be deleted.");
    }
    const attendees = await tx.raidAttendee.findMany({ where: { raidId: id } });
    const released = await tx.dkpAdjustment.findMany({ where: { raidId: id } });
    await tx.raidDeletion.create({
      data: { raidId: id, deletedBy: adminId, snapshot: JSON.stringify({ raid, attendees, released }) },
    });
    await tx.dkpAdjustment.deleteMany({ where: { raidId: id } });
    await tx.raidAttendee.deleteMany({ where: { raidId: id } });
    await tx.raid.delete({ where: { id } });
  }, { isolationLevel: "Serializable", timeout: 20_000 });
}

export async function listNewCharacters() {
  const roster = await loadRoster(db);
  return roster.characters
    .filter((c) => c.status === "PENDING")
    .map((c) => {
      const link = roster.linkFor(c.name);
      return {
        id: c.id,
        name: c.name,
        className: c.className,
        claimedAs: link ? (link.main.toLowerCase() === c.name.toLowerCase() ? "main" : `alt of ${link.main}`) : null,
      };
    });
}

export type CharacterVerdict = { action: "main" | "reject" } | { action: "alt"; altOf: string };

async function decide(tx: Prisma.TransactionClient, id: number, verdict: CharacterVerdict, adminId: string) {
  const roster = await loadRoster(tx);
  const character = roster.byId.get(id);
  if (character?.status !== "PENDING") throw new ProfileError("That character is no longer waiting.");

  let main = character;
  if (verdict.action === "alt") {
    const named = roster.find(verdict.altOf);
    main = named ? roster.mainOf(roster.groupOf(named)) : character;
    if (!named || main.id === id || main.status !== "ACTIVE") {
      throw new ProfileError("Choose an existing, approved character as the main.");
    }
    await tx.rosterCharacter.updateMany({
      where: { OR: [{ id }, { poolId: id }] },
      data: { poolId: main.poolId },
    });
  }
  const rejected = verdict.action === "reject";
  await tx.rosterCharacter.update({
    where: { id },
    data: { status: rejected ? "REJECTED" : "ACTIVE", active: !rejected },
  });
  await tx.characterDecision.create({
    data: {
      characterId: id,
      decision: verdict.action.toUpperCase(),
      altOf: verdict.action === "alt" ? main.id : null,
      decidedBy: adminId,
    },
  });
  if (!rejected) await releaseHeldDkp(tx, id, main.name, adminId);
}

/** Approves a new character as a main, attaches it to an existing main, or rejects it. */
export async function decideCharacter(id: number, verdict: CharacterVerdict, adminId: string): Promise<void> {
  await db.$transaction((tx) => decide(tx, id, verdict, adminId), { isolationLevel: "Serializable", timeout: 20_000 });
}

/** Registers a character first seen outside a raid dump, such as in a loot log. */
export async function addCharacter(name: string, verdict: CharacterVerdict, adminId: string): Promise<void> {
  if (!NAME.test(name)) throw new ProfileError("That is not a character name.");
  await db.$transaction(async (tx) => {
    const roster = await loadRoster(tx);
    if (roster.find(name)) throw new ProfileError(`${name} is already on the roster.`);
    const link = roster.linkFor(name);
    if (link && link.main.toLowerCase() !== name.toLowerCase() && (verdict.action !== "alt" ||
        roster.find(verdict.altOf)?.name.toLowerCase() !== link.main.toLowerCase())) {
      throw new ProfileError(`${name} is registered as an alt of ${link.main}.`);
    }
    const { id } = await tx.rosterCharacter.create({ data: { name, poolId: 0, status: "PENDING" } });
    await tx.rosterCharacter.update({ where: { id }, data: { poolId: id } });
    await decide(tx, id, verdict, adminId);
  }, { isolationLevel: "Serializable", timeout: 20_000 });
}
