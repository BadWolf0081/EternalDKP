-- Creates the character-link tables. Additive and safe to run again:
-- it never alters or drops existing tables.
CREATE TABLE IF NOT EXISTS `CharacterProfile` (
    `discordId` VARCHAR(32) NOT NULL,
    `mainCharacter` VARCHAR(64) NOT NULL,
    `alts` LONGTEXT NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,
    PRIMARY KEY (`discordId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CharacterProfileRevision` (
    `id` CHAR(36) NOT NULL,
    `discordId` VARCHAR(32) NOT NULL,
    `mainCharacter` VARCHAR(64) NOT NULL,
    `alts` LONGTEXT NOT NULL,
    `recordedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `CharacterProfileRevision_discordId_recordedAt_idx`(`discordId`, `recordedAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `CharacterProfileRevision_discordId_fkey` FOREIGN KEY (`discordId`)
        REFERENCES `CharacterProfile`(`discordId`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CharacterClaim` (
    `nameKey` VARCHAR(64) NOT NULL,
    `discordId` VARCHAR(32) NOT NULL,
    INDEX `CharacterClaim_discordId_idx`(`discordId`),
    PRIMARY KEY (`nameKey`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `MainChangeRequest` (
    `id` CHAR(36) NOT NULL,
    `discordId` VARCHAR(32) NOT NULL,
    `displayName` VARCHAR(128) NOT NULL,
    `fromMain` VARCHAR(64) NOT NULL,
    `toMain` VARCHAR(64) NOT NULL,
    `status` VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    `pendingKey` VARCHAR(32) NULL,
    `requestedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `decidedBy` VARCHAR(32) NULL,
    `decidedAt` DATETIME(3) NULL,
    UNIQUE INDEX `MainChangeRequest_pendingKey_key`(`pendingKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `StandingsCharacter` (
    `position` INTEGER NOT NULL,
    `name` VARCHAR(64) NOT NULL,
    `dkp` DECIMAL(18, 4) NOT NULL,
    `attendance` VARCHAR(24) NOT NULL,
    `guildRank` VARCHAR(64) NULL,
    `className` VARCHAR(32) NULL,
    `lastRaid` VARCHAR(8) NULL,
    `lastItem` VARCHAR(255) NULL,
    `lastItemDate` VARCHAR(8) NULL,
    `type` VARCHAR(8) NULL,
    `alts` TEXT NULL,
    `inactive` BOOLEAN NOT NULL DEFAULT false,
    `importedAt` DATETIME(3) NOT NULL,
    PRIMARY KEY (`position`)
) DEFAULT CHARACTER SET utf8mb4;
