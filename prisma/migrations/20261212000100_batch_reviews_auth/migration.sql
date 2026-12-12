ALTER TABLE `User` ADD COLUMN `passwordHash` VARCHAR(255) NULL, ADD COLUMN `role` VARCHAR(20) NOT NULL DEFAULT 'INSPECTOR';
CREATE TABLE `Session` (
 `id` VARCHAR(64) NOT NULL, `userId` INTEGER NOT NULL, `expiresAt` DATETIME(3) NOT NULL,
 PRIMARY KEY (`id`), INDEX `Session_expiresAt_idx` (`expiresAt`),
 CONSTRAINT `Session_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `Batch` (
 `id` INTEGER NOT NULL AUTO_INCREMENT, `code` VARCHAR(50) NOT NULL, `name` VARCHAR(100) NOT NULL,
 `fruitType` VARCHAR(50) NOT NULL, `supplier` VARCHAR(150) NULL, `quantity` INTEGER NOT NULL, `unit` VARCHAR(30) NOT NULL,
 `receivedAt` DATETIME(3) NOT NULL, `notes` TEXT NULL, `status` VARCHAR(20) NOT NULL DEFAULT 'OPEN',
 `rottenThreshold` DOUBLE NOT NULL DEFAULT 20, `activeScans` INTEGER NOT NULL DEFAULT 0, `revision` INTEGER NOT NULL DEFAULT 0,
 `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), `completedAt` DATETIME(3) NULL, `ownerId` INTEGER NOT NULL,
 PRIMARY KEY (`id`), UNIQUE INDEX `Batch_code_key` (`code`), INDEX `Batch_ownerId_createdAt_idx` (`ownerId`, `createdAt`),
 CONSTRAINT `Batch_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `User` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `ScanHistory`
 ADD COLUMN `ownerId` INTEGER NULL, ADD COLUMN `batchId` INTEGER NULL,
 ADD COLUMN `processStatus` VARCHAR(20) NOT NULL DEFAULT 'COMPLETED',
 ADD COLUMN `fruitModelVersion` VARCHAR(100) NULL, ADD COLUMN `qualityModelVersion` VARCHAR(100) NULL,
 ADD COLUMN `reviewRequired` BOOLEAN NOT NULL DEFAULT true,
 ADD INDEX `ScanHistory_ownerId_createdAt_idx` (`ownerId`, `createdAt`),
 ADD INDEX `ScanHistory_batchId_createdAt_idx` (`batchId`, `createdAt`),
 ADD CONSTRAINT `ScanHistory_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
 ADD CONSTRAINT `ScanHistory_batchId_fkey` FOREIGN KEY (`batchId`) REFERENCES `Batch` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;
CREATE TABLE `ScanReview` (
 `id` INTEGER NOT NULL AUTO_INCREMENT, `scanId` INTEGER NOT NULL, `reviewerId` INTEGER NOT NULL,
 `fruitType` VARCHAR(50) NULL, `qualityStatus` VARCHAR(20) NULL, `unsuitable` BOOLEAN NOT NULL DEFAULT false,
 `notes` TEXT NULL, `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 PRIMARY KEY (`id`), INDEX `ScanReview_scanId_id_idx` (`scanId`, `id`),
 CONSTRAINT `ScanReview_scanId_fkey` FOREIGN KEY (`scanId`) REFERENCES `ScanHistory` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT `ScanReview_reviewerId_fkey` FOREIGN KEY (`reviewerId`) REFERENCES `User` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
