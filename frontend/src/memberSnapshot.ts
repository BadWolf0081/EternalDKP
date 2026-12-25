export interface SnapshotMember {
  id: number;
  name: string;
  dkp: string;
  attendance: string;
  attendancePercent: number | null;
}

export type SnapshotSortField = "name" | "attendance" | "dkp";
export type SnapshotSortDirection = "ascending" | "descending";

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
