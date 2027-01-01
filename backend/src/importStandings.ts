import { createReadStream } from "node:fs";
import { copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";
import config from "./config.js";
import { readEqdkpTables, snapshotFromTables } from "./services/eqdkp.js";
import { historySql } from "./services/historySql.js";
import { parseMemberSnapshot } from "./services/standings.js";
import { standingsSql } from "./services/standingsSql.js";

async function main() {
  const source = process.argv[2];
  if (!source) throw new Error("Usage: npm run import:standings -- <file>");
  const target = config.get().standings.snapshotPath;
  if (!path.isAbsolute(target)) throw new Error("The standings snapshot path must be absolute.");

  // npm runs workspace scripts inside backend/; resolve from where the user typed the command.
  const file = path.resolve(process.env.INIT_CWD ?? process.cwd(), source);
  // EQdkp counts attendance back from today; its backup filename records when that was.
  const madeAt = /_(\d{10})_/.exec(path.basename(file))?.[1];
  const tables = file.toLowerCase().endsWith(".sql")
    ? await readEqdkpTables(createInterface({ input: createReadStream(file, "utf8"), crlfDelay: Infinity }))
    : null;
  const text = tables
    ? snapshotFromTables(tables, { now: madeAt ? Number(madeAt) : undefined })
    : await readFile(file, "utf8");
  const members = parseMemberSnapshot(text);

  await mkdir(path.dirname(target), { recursive: true });
  try {
    await copyFile(target, `${target}.bak`);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  await writeFile(`${target}.tmp`, text, "utf8");
  await rename(`${target}.tmp`, target);
  const sqlFile = path.join(path.dirname(target), "standings.sql");
  await writeFile(sqlFile, standingsSql(members, new Date()), "utf8");
  console.log(`Imported ${members.length} characters into ${target}`);
  if (!tables) {
    console.log(`To load them into MariaDB, run: mariadb -u <user> -p <database> < ${sqlFile}`);
    return;
  }
  const history = await historySql(tables);
  const historyFile = path.join(path.dirname(target), "history.sql");
  await writeFile(historyFile, history.sql, "utf8");
  console.log(Object.entries(history.counts).map(([name, count]) => `${count} ${name}`).join(", "));
  console.log(`To load the full history into MariaDB, run: mariadb -u <user> -p <database> < ${historyFile}`);
}

main().catch((error) => {
  console.error(`Import failed, standings unchanged: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
});
