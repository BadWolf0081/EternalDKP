export interface SnapshotMember {
  id: number;
  name: string;
  dkp: string;
  attendance: string;
  attendancePercent: number | null;
}

export type SnapshotSortField = "name" | "attendance" | "dkp";
export type SnapshotSortDirection = "ascending" | "descending";

export const MAX_SNAPSHOT_BYTES = 1_000_000;

export function parseMemberSnapshot(text: string): SnapshotMember[] {
  if (text.length > MAX_SNAPSHOT_BYTES || new TextEncoder().encode(text).byteLength > MAX_SNAPSHOT_BYTES) {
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
  if (members.length === 0) throw new Error("No member rows found.");
  return members;
}

function fixedPoint(value: string): bigint {
  const negative = value.startsWith("-");
  const [whole, fraction = ""] = (negative ? value.slice(1) : value).split(".");
  const amount = BigInt(whole) * 10_000n + BigInt(fraction.padEnd(4, "0"));
  return negative ? -amount : amount;
}

export function sortSnapshotMembers(
  members: SnapshotMember[],
  field: SnapshotSortField,
  direction: SnapshotSortDirection,
): SnapshotMember[] {
  const sign = direction === "ascending" ? 1 : -1;
  return [...members].sort((a, b) => {
    let comparison: number;
    if (field === "name") {
      comparison = a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    } else if (field === "dkp") {
      const left = fixedPoint(a.dkp);
      const right = fixedPoint(b.dkp);
      comparison = left < right ? -1 : left > right ? 1 : 0;
    } else {
      if (a.attendancePercent === null) return b.attendancePercent === null ? 0 : 1;
      if (b.attendancePercent === null) return -1;
      comparison = a.attendancePercent - b.attendancePercent;
    }
    return comparison * sign || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.id - b.id;
  });
}
