-- Worn equipment from a member's inventory file. augSlot 0 is the item itself.

CREATE TABLE IF NOT EXISTS `CharacterGear` (
  `nameKey` VARCHAR(64) NOT NULL,
  `slot` VARCHAR(16) NOT NULL,
  `augSlot` INTEGER NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `uploadedBy` VARCHAR(32) NOT NULL,
  `uploadedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`nameKey`, `slot`, `augSlot`),
  KEY `CharacterGear_name_idx` (`name`)
) DEFAULT CHARACTER SET utf8mb4;
