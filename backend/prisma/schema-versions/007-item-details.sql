-- Item stats looked up on Allakhazam, cached by item name. A NULL detail records that nothing was found.

CREATE TABLE IF NOT EXISTS `ItemDetail` (
  `name` VARCHAR(255) NOT NULL,
  `detail` LONGTEXT NULL,
  `fetchedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`name`)
) DEFAULT CHARACTER SET utf8mb4;
