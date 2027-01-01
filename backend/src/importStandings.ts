import { copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import config from "./config.js";
import { parseMemberSnapshot } from "./services/standings.js";

async function main() {
  const source = process.argv[2];
  if (!source) throw new Error("Usage: npm run import:standings -- <file>");
  const target = config.get().standings.snapshotPath;
  if (!path.isAbsolute(target)) throw new Error("The standings snapshot path must be absolute.");

  // npm runs workspace scripts inside backend/; resolve from where the user typed the command.
  const text = await readFile(path.resolve(process.env.INIT_CWD ?? process.cwd(), source), "utf8");
  const members = parseMemberSnapshot(text);

  await mkdir(path.dirname(target), { recursive: true });
  try {
    await copyFile(target, `${target}.bak`);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  await writeFile(`${target}.tmp`, text, "utf8");
  await rename(`${target}.tmp`, target);
  console.log(`Imported ${members.length} characters into ${target}`);
}

main().catch((error) => {
  console.error(`Import failed, standings unchanged: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
});
