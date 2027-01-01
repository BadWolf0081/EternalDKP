-- Raid uploads, new-character approval and alt-merge approval.

ALTER TABLE `RosterCharacter` ADD COLUMN IF NOT EXISTS `status` VARCHAR(8) NOT NULL DEFAULT 'ACTIVE';

-- createdBy is set only on rows made on this site, never on imported ones.
ALTER TABLE `Raid`
  ADD COLUMN IF NOT EXISTS `createdBy` VARCHAR(32) NULL,
  ADD COLUMN IF NOT EXISTS `uploadKey` CHAR(36) NULL;

ALTER TABLE `Raid` ADD UNIQUE INDEX IF NOT EXISTS `Raid_uploadKey_key` (`uploadKey`);

-- NULL dkp means the raid's value; NULL dkpTo means the attendee.
ALTER TABLE `RaidAttendee`
  ADD COLUMN IF NOT EXISTS `dkp` DECIMAL(18, 4) NULL,
  ADD COLUMN IF NOT EXISTS `dkpTo` INTEGER NULL;

ALTER TABLE `DkpAdjustment` ADD COLUMN IF NOT EXISTS `createdBy` VARCHAR(32) NULL;

CREATE TABLE IF NOT EXISTS `AltLinkRequest` (
  `id` CHAR(36) NOT NULL,
  `discordId` VARCHAR(32) NOT NULL,
  `displayName` VARCHAR(128) NOT NULL,
  `characterName` VARCHAR(64) NOT NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'PENDING',
  `pendingKey` VARCHAR(64) NULL,
  `requestedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `decidedBy` VARCHAR(32) NULL,
  `decidedAt` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `AltLinkRequest_pendingKey_key` (`pendingKey`)
) DEFAULT CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS `CharacterDecision` (
  `id` CHAR(36) NOT NULL,
  `characterId` INTEGER NOT NULL,
  `decision` VARCHAR(8) NOT NULL,
  `altOf` INTEGER NULL,
  `decidedBy` VARCHAR(32) NOT NULL,
  `decidedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4;
