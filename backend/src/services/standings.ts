import { readFile, stat } from "node:fs/promises";

export interface SnapshotDetails {
  rank?: string;
  className?: string;
  lastRaid?: string;
  lastItem?: string;
  lastItemDate?: string;
  type?: string;
  alts?: string[];
  inactive?: boolean;
}

export interface SnapshotMember extends SnapshotDetails {
  id: number;
  name: string;
  dkp: string;
  attendance: string;
  attendancePercent: number | null;
}

const CLASS_NAMES = new Set([
  "bard", "beastlord", "berserker", "cleric", "druid", "enchanter", "magician", "monk",
  "necromancer", "paladin", "ranger", "rogue", "shadow knight", "shaman", "warrior", "wizard", "unknown",
]);
const DATE = /^\d{2}\.\d{2}\.\d{2}$/;

// Anchored on the class name and dates because copying the table can drop empty cells.
function parseDetails(fields: string[]): SnapshotDetails {
  const cells = fields.filter(Boolean);
  const tags: SnapshotDetails = {};
  if (cells.at(-1) === "inactive") tags.inactive = Boolean(cells.pop());
  if (cells.at(-1)?.startsWith("alts:")) tags.alts = cells.pop()!.slice(5).split(",");
  const classIndex = cells.findIndex((cell) => CLASS_NAMES.has(cell.toLowerCase()));
  if (classIndex === -1) return tags;
  const details: SnapshotDetails = { ...tags, className: cells[classIndex] };
  if (classIndex > 0) details.rank = cells.slice(0, classIndex).join(" ");
  const rest = cells.slice(classIndex + 1);
  if (/^(main|twink)$/i.test(rest.at(-1) ?? "")) details.type = rest.pop();
  if (DATE.test(rest[0] ?? "")) details.lastRaid = rest.shift();
  if (DATE.test(rest.at(-1) ?? "")) details.lastItemDate = rest.pop();
  if (rest.length) details.lastItem = rest.join(" ");
  return details;
}

const MAX_SNAPSHOT_BYTES = 1_000_000;

export function parseMemberSnapshot(text: string): SnapshotMember[] {
  if (Buffer.byteLength(text, "utf8") > MAX_SNAPSHOT_BYTES) {
    throw new Error("The snapshot must be 1 MB or smaller.");
  }
  const members: SnapshotMember[] = [];
  const names = new Set<string>();
  let pendingRank = false;
  const lines = text.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/);
  for (const [index, rawLine] of lines.entries()) {
    const line = rawLine.trim();
    if (!line || /^(#\s+)?Name\s+Current\b/i.test(line)) continue;
    if (/^\d+$/.test(line)) {
      if (pendingRank) throw new Error(`Line ${index + 1}: expected a member after the rank.`);
      pendingRank = true;
      continue;
    }
    const fields = line.split(/\t+| {2,}/).map((field) => field.trim());
    if (!pendingRank && /^\d+$/.test(fields[0])) fields.shift();
    else if (!pendingRank) throw new Error(`Line ${index + 1}: expected a rank before the member.`);
    pendingRank = false;
    const [name, dkp, attendance] = fields;
    if (!name || !dkp || !attendance || !/^-?\d{1,14}(?:\.\d{1,4})?$/.test(dkp)) {
      throw new Error(`Line ${index + 1}: expected a name, DKP amount, and attendance.`);
    }
    let attendancePercent: number | null = null;
    if (attendance !== "N/A") {
      const match = /^(\d{1,3})%\s+\((\d+)\/(\d+)\)$/.exec(attendance);
      if (!match) throw new Error(`Line ${index + 1}: expected attendance like 75% (3/4) or N/A.`);
      const percent = Number(match[1]);
      const attended = Number(match[2]);
      const eligible = Number(match[3]);
      if (percent > 100 || !Number.isSafeInteger(attended) || !Number.isSafeInteger(eligible) ||
          eligible === 0 || attended > eligible) {
        throw new Error(`Line ${index + 1}: invalid attendance values.`);
      }
      attendancePercent = percent;
    }
    if (names.has(name.toLowerCase())) throw new Error(`Line ${index + 1}: duplicate character name.`);
    names.add(name.toLowerCase());
    members.push({ id: index, name, dkp, attendance, attendancePercent, ...parseDetails(fields.slice(3)) });
  }
  if (pendingRank) throw new Error("The last rank has no member row.");
  if (!members.length) throw new Error("No member rows found.");
  return members;
}

export async function readStandingsSnapshot(snapshotPath: string) {
  const info = await stat(snapshotPath);
  if (!info.isFile() || info.size > MAX_SNAPSHOT_BYTES) throw new Error("Invalid snapshot file.");
  return {
    members: parseMemberSnapshot(await readFile(snapshotPath, "utf8")),
    updatedAt: info.mtime.toISOString(),
  };
}
