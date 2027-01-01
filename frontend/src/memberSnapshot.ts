export interface SnapshotMember {
  id: number;
  name: string;
  dkp: string;
  attendance: string;
  attendancePercent: number | null;
  rank?: string;
  className?: string;
  lastRaid?: string;
  lastItem?: string;
  lastItemDate?: string;
  type?: string;
  alts?: string[];
  inactive?: boolean;
}

/** True when the name is this character or one of the alts sharing its pool. */
export const hasCharacter = (member: SnapshotMember, matches: (name: string) => boolean) =>
  [member.name, ...(member.alts ?? [])].some((name) => matches(name.toLowerCase()));

export type SnapshotSortField =
  "name" | "attendance" | "dkp" | "rank" | "className" | "lastRaid" | "lastItem" | "lastItemDate" | "type";
export type SnapshotSortDirection = "ascending" | "descending";

function fixedPoint(value: string): bigint {
  const negative = value.startsWith("-");
  const [whole, fraction = ""] = (negative ? value.slice(1) : value).split(".");
  const amount = BigInt(whole) * 10_000n + BigInt(fraction.padEnd(4, "0"));
  return negative ? -amount : amount;
}

/** Ranks by DKP, highest first; tied members share a rank. */
export function rankByDkp(members: SnapshotMember[]): Map<number, number> {
  const ranks = new Map<number, number>();
  let previous: bigint | null = null;
  let rank = 0;
  sortSnapshotMembers(members, "dkp", "descending").forEach((member, index) => {
    const amount = fixedPoint(member.dkp);
    if (amount !== previous) rank = index + 1;
    previous = amount;
    ranks.set(member.id, rank);
  });
  return ranks;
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
    } else if (field !== "attendance") {
      // Source dates are MM.DD.YY; reorder to YY.MM.DD so they compare chronologically.
      const key = (value = "") => field === "lastRaid" || field === "lastItemDate"
        ? value.replace(/^(\d\d\.\d\d)\.(\d\d)$/, "$2.$1") : value;
      const left = key(a[field]);
      const right = key(b[field]);
      if (!left || !right) return left ? -1 : right ? 1 : 0;
      comparison = left.localeCompare(right, undefined, { sensitivity: "base" });
    } else {
      if (a.attendancePercent === null) return b.attendancePercent === null ? 0 : 1;
      if (b.attendancePercent === null) return -1;
      comparison = a.attendancePercent - b.attendancePercent;
    }
    return comparison * sign || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.id - b.id;
  });
}
