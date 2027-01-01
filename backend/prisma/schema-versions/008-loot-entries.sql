-- Loot entered on this site, and a copy of every loot entry an admin removes.

ALTER TABLE `LootItem`
  ADD COLUMN IF NOT EXISTS `basePrice` DECIMAL(18,4) NULL,
  ADD COLUMN IF NOT EXISTS `discount` INTEGER NULL,
  ADD COLUMN IF NOT EXISTS `createdBy` VARCHAR(32) NULL,
  ADD COLUMN IF NOT EXISTS `entryKey` CHAR(36) NULL;

CREATE UNIQUE INDEX IF NOT EXISTS `LootItem_entryKey_key` ON `LootItem` (`entryKey`);

CREATE TABLE IF NOT EXISTS `LootRemoval` (
  `itemId` INTEGER NOT NULL,
  `snapshot` LONGTEXT NOT NULL,
  `removedBy` VARCHAR(32) NOT NULL,
  `removedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`itemId`, `removedAt`)
) DEFAULT CHARACTER SET utf8mb4;
