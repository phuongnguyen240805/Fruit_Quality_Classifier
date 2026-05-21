-- CreateTable
CREATE TABLE `ScanHistory` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `createdAt` TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `fruitType` VARCHAR(50) NOT NULL,
    `fruitConfidence` DOUBLE NOT NULL,
    `qualityStatus` VARCHAR(50) NOT NULL,
    `qualityConfidence` DOUBLE NOT NULL,
    `originalImage` LONGTEXT NULL,
    `heatmapImage` LONGTEXT NULL,
    `advice` TEXT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
