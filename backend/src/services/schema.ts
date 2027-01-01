import { readdir, readFile } from "node:fs/promises";
import { db } from "./profiles.js";

// Resolves to backend/prisma from both src/services and dist/services.
const VERSIONS = new URL("../../prisma/schema-versions/", import.meta.url);

/**
 * Applies every schema version not yet recorded in SchemaVersion, in order.
 * MariaDB commits DDL immediately, so each script must be safe to run again if it stops partway.
 * Add a new numbered file for each change; never edit one that has been released.
 */
export async function upgradeDatabase(): Promise<number> {
  await db.$executeRawUnsafe(
    "CREATE TABLE IF NOT EXISTS `SchemaVersion` (`version` INTEGER NOT NULL, `name` VARCHAR(128) NOT NULL, "
      + "`appliedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (`version`))",
  );
  const applied = new Set((await db.schemaVersion.findMany()).map((row) => row.version));
  const files = (await readdir(VERSIONS)).filter((name) => /^\d{3}-.+\.sql$/.test(name)).sort();
  let current = Math.max(0, ...applied);

  for (const name of files) {
    const version = Number(name.slice(0, 3));
    if (applied.has(version)) continue;
    const sql = (await readFile(new URL(name, VERSIONS), "utf8")).replace(/^\s*--.*$/gm, "");
    for (const statement of sql.split(/;\s*$/m)) {
      if (statement.trim()) await db.$executeRawUnsafe(statement);
    }
    await db.schemaVersion.create({ data: { version, name } });
    console.log(`Database upgraded to version ${version} (${name})`);
    current = Math.max(current, version);
  }
  return current;
}
