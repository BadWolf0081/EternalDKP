// Converts an EQdkp Plus SQL backup into the standings snapshot format.
// Only character, raid, item and adjustment tables are read; account data is ignored.

const TABLES = [
  "members", "member_ranks", "raids", "raid_attendees", "items", "adjustments", "multidkp2event", "events",
] as const;
type Table = (typeof TABLES)[number];
type Row = Record<string, string>;

const CLASSES: Record<string, string> = {
  1: "Bard", 2: "Beastlord", 3: "Berserker", 4: "Enchanter", 5: "Magician", 6: "Monk", 7: "Necromancer",
  8: "Paladin", 9: "Ranger", 10: "Rogue", 11: "Shadow Knight", 12: "Shaman", 13: "Warrior", 14: "Wizard",
  15: "Cleric", 16: "Druid",
};

const INSERT = /^INSERT INTO `?\w*?_(members|member_ranks|raids|raid_attendees|items|adjustments|multidkp2event|events)`? \(([^)]*)\) VALUES /;
const VALUE = /\s*(?:'((?:[^'\\]|\\[\s\S]|'')*)'|([^,')]+))\s*([,)])/y;

function parseValues(sql: string, start: number): string[] | null {
  const values: string[] = [];
  VALUE.lastIndex = sql.indexOf("(", start) + 1;
  for (;;) {
    const match = VALUE.exec(sql);
    if (!match) return null;
    values.push(match[1] !== undefined
      ? match[1].replace(/''/g, "'").replace(/\\([\s\S])/g, "$1")
      : match[2].trim());
    if (match[3] === ")") return values;
  }
}

export type EqdkpTables = Record<Table, Row[]>;

export async function readEqdkpTables(lines: AsyncIterable<string> | Iterable<string>): Promise<EqdkpTables> {
  const tables = Object.fromEntries(TABLES.map((name) => [name, [] as Row[]])) as Record<Table, Row[]>;
  let statement = "";
  for await (const line of lines) {
    if (!statement && !INSERT.test(line)) continue;
    statement += statement ? `\n${line}` : line;
    if (!statement.trimEnd().endsWith(");")) continue;
    const head = INSERT.exec(statement)!;
    const columns = head[2].split(",").map((column) => column.replace(/[`\s]/g, ""));
    const values = parseValues(statement, head[0].length);
    if (!values || values.length !== columns.length) throw new Error(`Could not read a ${head[1]} row.`);
    tables[head[1] as Table].push(Object.fromEntries(columns.map((column, i) => [column, values[i]])));
    statement = "";
  }
  if (!tables.members.length) throw new Error("No EQdkp Plus characters found in this file.");
  return tables;
}

// DKP is summed in ten-thousandths so no floating-point error accumulates.
export function units(value: string): bigint {
  const match = /^(-?)(\d+)(?:\.(\d*))?$/.exec(value);
  if (!match) throw new Error("Unexpected DKP amount in backup.");
  const fraction = (match[3] ?? "").padEnd(5, "0");
  const amount = BigInt(match[2]) * 10_000n + BigInt(fraction.slice(0, 4)) + (fraction[4] >= "5" ? 1n : 0n);
  return match[1] ? -amount : amount;
}

export function formatUnits(amount: bigint): string {
  const digits = (amount < 0n ? -amount : amount).toString().padStart(5, "0");
  const fraction = digits.slice(-4).replace(/0+$/, "").padEnd(2, "0");
  return `${amount < 0n ? "-" : ""}${digits.slice(0, -4)}.${fraction}`;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

export const clean = (value: string) => value
  .replace(/&(#\d+|amp|lt|gt|quot|apos);/g, (_, code: string) =>
    code.startsWith("#") ? String.fromCodePoint(Number(code.slice(1))) : ENTITIES[code])
  .replace(/\s+/g, " ")
  .trim();

interface Options {
  /** Unix seconds that end the 30-day attendance window. Defaults to the latest raid. */
  now?: number;
  timeZone?: string;
}

/** Formats Unix seconds as MM.DD.YY, the way the old site showed dates. */
export function dateFormatter(timeZone = "America/New_York") {
  const format = new Intl.DateTimeFormat("en-US", { timeZone, month: "2-digit", day: "2-digit", year: "2-digit" });
  return (seconds: number) => format.format(seconds * 1000).replace(/\//g, ".");
}

/** Resolves members to the main whose DKP pool they share. */
export function memberIndex(tables: EqdkpTables) {
  const byId = new Map(tables.members.map((member) => [member.member_id, member]));
  const mainOf = (id: string) => {
    const main = byId.get(id)?.member_main_id;
    return main && byId.has(main) ? main : id;
  };
  const ranks = new Map(tables.member_ranks.map((rank) => [rank.rank_id, clean(rank.rank_name)]));
  const classOf = (member: Record<string, string>) =>
    CLASSES[/"class":"?(\d+)/.exec(member.profiledata)?.[1] ?? ""] ?? "Unknown";
  return { byId, mainOf, ranks, classOf };
}

export async function convertEqdkpBackup(
  lines: AsyncIterable<string> | Iterable<string>,
  options: Options = {},
): Promise<string> {
  return snapshotFromTables(await readEqdkpTables(lines), options);
}

export function snapshotFromTables(tables: EqdkpTables, { now, timeZone }: Options = {}): string {
  const date = dateFormatter(timeZone);
  const { byId, mainOf, ranks, classOf } = memberIndex(tables);

  const pools = new Map<string, {
    dkp: bigint; active: boolean; alts: string[]; raids: Set<string>;
    lastRaid: number; lastItem: string; lastItemDate: number;
  }>();
  for (const member of tables.members) {
    const id = mainOf(member.member_id);
    const pool = pools.get(id) ?? {
      dkp: 0n, active: false, alts: [], raids: new Set<string>(), lastRaid: 0, lastItem: "", lastItemDate: 0,
    };
    pools.set(id, pool);
    pool.active ||= member.member_status === "1";
    if (id !== member.member_id) pool.alts.push(clean(member.member_name));
  }
  const poolOf = (memberId: string) => pools.get(mainOf(memberId));

  const excluded = new Set(
    tables.multidkp2event.filter((row) => row.multidkp2event_no_attendance === "1").map((row) => row.multidkp2event_event_id),
  );
  const raids = new Map(tables.raids.map((raid) => [raid.raid_id, raid]));
  const end = now ?? tables.raids.reduce((latest, raid) => Math.max(latest, Number(raid.raid_date)), 0);
  const recent = new Set(
    tables.raids
      .filter((raid) => !excluded.has(raid.event_id)
        && Number(raid.raid_date) <= end && Number(raid.raid_date) > end - 30 * 86_400)
      .map((raid) => raid.raid_id),
  );

  for (const { raid_id, member_id } of tables.raid_attendees) {
    const pool = poolOf(member_id);
    const raid = raids.get(raid_id);
    if (!pool || !raid) continue;
    pool.dkp += units(raid.raid_value);
    pool.lastRaid = Math.max(pool.lastRaid, Number(raid.raid_date));
    if (recent.has(raid_id)) pool.raids.add(raid_id);
  }
  for (const item of tables.items) {
    const pool = poolOf(item.member_id);
    if (!pool) continue;
    pool.dkp -= units(item.item_value);
    if (Number(item.item_date) >= pool.lastItemDate) {
      pool.lastItemDate = Number(item.item_date);
      pool.lastItem = clean(item.item_name);
    }
  }
  for (const adjustment of tables.adjustments) {
    const pool = poolOf(adjustment.member_id);
    if (pool) pool.dkp += units(adjustment.adjustment_value);
  }

  const rows = [...pools].sort(([, a], [, b]) => (a.dkp < b.dkp ? 1 : a.dkp > b.dkp ? -1 : 0));
  return rows.map(([id, pool], index) => {
    const member = byId.get(id)!;
    const attendance = recent.size
      ? `${Math.round((pool.raids.size / recent.size) * 100)}% (${pool.raids.size}/${recent.size})`
      : "N/A";
    return [
      index + 1,
      clean(member.member_name),
      formatUnits(pool.dkp),
      attendance,
      ranks.get(member.member_rank_id),
      classOf(member),
      pool.lastRaid ? date(pool.lastRaid) : "",
      pool.lastItem,
      pool.lastItemDate ? date(pool.lastItemDate) : "",
      "Main",
      pool.alts.length ? `alts:${pool.alts.join(",")}` : "",
      pool.active ? "" : "inactive",
    ].filter((cell) => cell !== "").join("\t");
  }).join("\n") + "\n";
}
