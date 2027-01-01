-- Audit record of characters an admin removed from a member.
CREATE TABLE IF NOT EXISTS `CharacterUnlink` (
    `id` CHAR(36) NOT NULL,
    `discordId` VARCHAR(32) NOT NULL,
    `characterName` VARCHAR(64) NOT NULL,
    `unlinkedBy` VARCHAR(32) NOT NULL,
    `unlinkedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `CharacterUnlink_discordId_idx`(`discordId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
