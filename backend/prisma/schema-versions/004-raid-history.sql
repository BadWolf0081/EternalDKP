-- Raid history imported from EQdkp Plus. Dates are Unix seconds.

CREATE TABLE IF NOT EXISTS `RosterCharacter` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(64) NOT NULL,
  `className` VARCHAR(32) NULL,
  `guildRank` VARCHAR(64) NULL,
  `poolId` INTEGER NOT NULL,
  `active` BOOLEAN NOT NULL DEFAULT true,
  PRIMARY KEY (`id`),
  INDEX `RosterCharacter_name_idx` (`name`),
  INDEX `RosterCharacter_poolId_idx` (`poolId`)
) DEFAULT CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS `RaidEvent` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `value` DECIMAL(18, 4) NOT NULL,
  `noAttendance` BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS `Raid` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `eventId` INTEGER NOT NULL,
  `raidedAt` INTEGER NOT NULL,
  `note` TEXT NULL,
  `value` DECIMAL(18, 4) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `Raid_raidedAt_idx` (`raidedAt`),
  INDEX `Raid_eventId_idx` (`eventId`)
) DEFAULT CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS `RaidAttendee` (
  `raidId` INTEGER NOT NULL,
  `characterId` INTEGER NOT NULL,
  PRIMARY KEY (`raidId`, `characterId`),
  INDEX `RaidAttendee_characterId_idx` (`characterId`)
) DEFAULT CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS `LootItem` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `characterId` INTEGER NOT NULL,
  `raidId` INTEGER NULL,
  `value` DECIMAL(18, 4) NOT NULL,
  `awardedAt` INTEGER NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `LootItem_characterId_idx` (`characterId`),
  INDEX `LootItem_raidId_idx` (`raidId`),
  INDEX `LootItem_awardedAt_idx` (`awardedAt`)
) DEFAULT CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS `DkpAdjustment` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `characterId` INTEGER NOT NULL,
  `raidId` INTEGER NULL,
  `value` DECIMAL(18, 4) NOT NULL,
  `reason` TEXT NULL,
  `adjustedAt` INTEGER NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `DkpAdjustment_characterId_idx` (`characterId`),
  INDEX `DkpAdjustment_raidId_idx` (`raidId`)
) DEFAULT CHARACTER SET utf8mb4;
