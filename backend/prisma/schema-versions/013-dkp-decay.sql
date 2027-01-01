-- Inactivity decay settings. Without a row, decay is off.

CREATE TABLE IF NOT EXISTS `DecaySetting` (
  `id` INTEGER NOT NULL,
  `enabled` BOOLEAN NOT NULL DEFAULT FALSE,
  `graceDays` INTEGER NOT NULL,
  `amount` DECIMAL(18, 4) NOT NULL,
  `intervalDays` INTEGER NOT NULL,
  `updatedBy` VARCHAR(32) NOT NULL,
  `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4;
