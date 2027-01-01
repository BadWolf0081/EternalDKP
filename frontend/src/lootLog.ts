// Reads loot messages from an EverQuest log in the browser, so chat never leaves the admin's computer.
export interface Drop {
  /** Local time of the log line, in seconds. */
  at: number;
  looter: string;
  item: string;
  quantity: number;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Anchored on the timestamp, so a chat message quoting a loot line is not a drop.
const LOOT = /^\[\w{3} (\w{3}) +(\d+) (\d\d):(\d\d):(\d\d) (\d{4})\] --(\w+) (?:has|have) looted (an?|\d+) (.+) from .+\.--\s*$/;

/** eqlog_Name_server.txt names the character behind "You have looted". */
export const logOwner = (fileName: string) => /^eqlog_([A-Za-z]+)_/.exec(fileName)?.[1] ?? null;

export function parseLootLine(line: string, owner: string | null): Drop | null {
  const found = LOOT.exec(line);
  if (!found) return null;
  const [, month, day, hour, minute, second, year, who, count, item] = found;
  const looter = who === "You" ? owner : who;
  if (!looter) return null;
  const at = new Date(Number(year), MONTHS.indexOf(month), Number(day), Number(hour), Number(minute), Number(second));
  return { at: at.getTime() / 1000, looter, item, quantity: Number(count) || 1 };
}

/** Streams the file, since a log can be hundreds of megabytes. */
export async function readLootLog(file: File): Promise<Drop[]> {
  const owner = logOwner(file.name);
  const reader = file.stream().pipeThrough(new TextDecoderStream("windows-1252")).getReader();
  const drops: Drop[] = [];
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    const lines = (rest + (value ?? "")).split("\n");
    rest = done ? "" : lines.pop()!;
    for (const line of lines) {
      const drop = line.includes(" looted ") ? parseLootLine(line, owner) : null;
      if (drop) drops.push(drop);
    }
    if (done) return drops;
  }
}

/** The same log line always gives the same entry key, so importing it twice charges once. */
export function entryKey(text: string): string {
  let hex = "";
  for (let seed = 0; seed < 4; seed++) {
    let hash = 0x811c9dc5 ^ seed;
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193 + seed * 2);
    hex += (hash >>> 0).toString(16).padStart(8, "0");
  }
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
}
