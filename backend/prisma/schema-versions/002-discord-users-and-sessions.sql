-- One row per Discord account that has logged in, with its linked characters.
CREATE TABLE IF NOT EXISTS `DiscordUser` (
    `discordId` VARCHAR(32) NOT NULL,
    `username` VARCHAR(64) NOT NULL,
    `displayName` VARCHAR(128) NOT NULL,
    `mainCharacter` VARCHAR(64) NULL,
    `alts` TEXT NULL,
    `firstLoginAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastLoginAt` DATETIME(3) NOT NULL,
    PRIMARY KEY (`discordId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Only a hash of the session cookie is stored.
CREATE TABLE IF NOT EXISTS `LoginSession` (
    `tokenHash` CHAR(64) NOT NULL,
    `discordId` VARCHAR(32) NOT NULL,
    `userData` TEXT NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    INDEX `LoginSession_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`tokenHash`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
