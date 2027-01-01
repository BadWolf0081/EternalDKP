-- Item icons fetched from Allakhazam and kept here. iconCheckedAt without an iconId means none was found.

ALTER TABLE `ItemDetail`
  ADD COLUMN IF NOT EXISTS `iconId` INTEGER NULL,
  ADD COLUMN IF NOT EXISTS `iconCheckedAt` DATETIME(3) NULL;

CREATE TABLE IF NOT EXISTS `ItemIcon` (
  `id` INTEGER NOT NULL,
  `image` MEDIUMBLOB NOT NULL,
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4;
