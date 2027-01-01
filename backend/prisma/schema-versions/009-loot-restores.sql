-- Who undid a loot removal, and when.

ALTER TABLE `LootRemoval`
  ADD COLUMN IF NOT EXISTS `restoredBy` VARCHAR(32) NULL,
  ADD COLUMN IF NOT EXISTS `restoredAt` DATETIME(3) NULL;
