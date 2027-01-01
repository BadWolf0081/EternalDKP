-- Guild name, server name and banner chosen by an admin. Holds at most the row with id 1.

CREATE TABLE IF NOT EXISTS `SiteSetting` (
  `id` INTEGER NOT NULL,
  `guildName` VARCHAR(64) NOT NULL,
  `serverName` VARCHAR(64) NOT NULL,
  `banner` MEDIUMBLOB NULL,
  `bannerType` VARCHAR(32) NULL,
  `updatedBy` VARCHAR(32) NOT NULL,
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4;
