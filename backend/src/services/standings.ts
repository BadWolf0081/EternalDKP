import { readFile, stat } from "node:fs/promises";

export interface SnapshotMember {
  id: number;
  name: string;
  dkp: string;
  attendance: string;
  attendancePercent: number | null;
}

const MAX_SNAPSHOT_BYTES = 1_000_000;

export function parseMemberSnapshot(text: string): SnapshotMember[] {
  if (Buffer.byteLength(text, "utf8") > MAX_SNAPSHOT_BYTES) {
    throw new Error("The snapshot must be 1 MB or smaller.");
  }
  const members: SnapshotMember[] = [];
  let pendingRank = false;
  const lines = text.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/);
  for (const [index, rawLine] of lines.entries()) {
    const line = rawLine.trim();
    if (!line) continue;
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
    members.push({ id: index, name, dkp, attendance, attendancePercent });
  }
  if (pendingRank) throw new Error("The last rank has no member row.");
  if (!members.length) throw new Error("No member rows found.");
  return members;
}

export async function readStandingsSnapshot(snapshotPath: string): Promise<SnapshotMember[]> {
  const info = await stat(snapshotPath);
  if (!info.isFile() || info.size > MAX_SNAPSHOT_BYTES) throw new Error("Invalid snapshot file.");
  return parseMemberSnapshot(await readFile(snapshotPath, "utf8"));
}
