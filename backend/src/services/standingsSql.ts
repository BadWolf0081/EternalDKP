import type { SnapshotMember } from "./standings.js";

// Must match the StandingsCharacter model in prisma/profile.prisma.
const TABLE = `CREATE TABLE IF NOT EXISTS \`StandingsCharacter\` (
  \`position\` INTEGER NOT NULL,
  \`name\` VARCHAR(64) NOT NULL,
  \`dkp\` DECIMAL(18, 4) NOT NULL,
  \`attendance\` VARCHAR(24) NOT NULL,
  \`guildRank\` VARCHAR(64) NULL,
  \`className\` VARCHAR(32) NULL,
  \`lastRaid\` VARCHAR(8) NULL,
  \`lastItem\` VARCHAR(255) NULL,
  \`lastItemDate\` VARCHAR(8) NULL,
  \`type\` VARCHAR(8) NULL,
  \`alts\` TEXT NULL,
  \`inactive\` BOOLEAN NOT NULL DEFAULT false,
  \`importedAt\` DATETIME(3) NOT NULL,
  PRIMARY KEY (\`position\`)
) DEFAULT CHARACTER SET utf8mb4;`;

const text = (value?: string) => (value ? `'${value.replace(/\\/g, "\\\\").replace(/'/g, "''")}'` : "NULL");

/** A script that replaces the standings table; safe to run again. */
export function standingsSql(members: SnapshotMember[], importedAt: Date): string {
  const at = text(importedAt.toISOString().replace("T", " ").replace("Z", ""));
  const rows = members.map((m, index) => `(${[
    index + 1, text(m.name), m.dkp, text(m.attendance), text(m.rank), text(m.className), text(m.lastRaid),
    text(m.lastItem), text(m.lastItemDate), text(m.type), text(m.alts?.join(",")), m.inactive ? 1 : 0, at,
  ].join(", ")})`);
  return [
    "SET NAMES utf8mb4;",
    TABLE,
    "START TRANSACTION;",
    "DELETE FROM `StandingsCharacter`;",
    "INSERT INTO `StandingsCharacter` (`position`, `name`, `dkp`, `attendance`, `guildRank`, `className`, "
      + "`lastRaid`, `lastItem`, `lastItemDate`, `type`, `alts`, `inactive`, `importedAt`) VALUES",
    `${rows.join(",\n")};`,
    "COMMIT;",
    "",
  ].join("\n");
}
