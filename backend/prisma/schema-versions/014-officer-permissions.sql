-- Officer levels: the guild rank they cover, the Discord role that grants them and what it may do.
-- Claims on characters of those ranks wait for an admin.

CREATE TABLE IF NOT EXISTS `RankRole` (
  `level` VARCHAR(8) NOT NULL,
  `rankName` VARCHAR(64) NOT NULL,
  `roleId` VARCHAR(32) NULL,
  `permissions` TEXT NOT NULL,
  `updatedBy` VARCHAR(32) NOT NULL,
  `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`level`)
) DEFAULT CHARACTER SET utf8mb4;

ALTER TABLE `AltLinkRequest`
  ADD COLUMN IF NOT EXISTS `rankClaim` BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS `asMain` BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS `otherAlts` TEXT NULL;
