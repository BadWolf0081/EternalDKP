-- A copy of every raid an admin deletes.

CREATE TABLE IF NOT EXISTS `RaidDeletion` (
  `raidId` INTEGER NOT NULL,
  `snapshot` LONGTEXT NOT NULL,
  `deletedBy` VARCHAR(32) NOT NULL,
  `deletedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`raidId`, `deletedAt`)
) DEFAULT CHARACTER SET utf8mb4;
