-- Adjustments posted together on this site share a key, so a retry cannot post them twice.

ALTER TABLE `DkpAdjustment` ADD COLUMN IF NOT EXISTS `batchKey` CHAR(36) NULL;

ALTER TABLE `DkpAdjustment`
  ADD UNIQUE INDEX IF NOT EXISTS `DkpAdjustment_batchKey_characterId_key` (`batchKey`, `characterId`);
