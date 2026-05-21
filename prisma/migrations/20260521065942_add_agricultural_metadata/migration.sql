-- AlterTable
ALTER TABLE `ScanHistory` ADD COLUMN `humidity` DOUBLE NULL,
    ADD COLUMN `province` VARCHAR(100) NULL,
    ADD COLUMN `season` VARCHAR(50) NULL,
    ADD COLUMN `temperature` DOUBLE NULL,
    ADD COLUMN `weather` VARCHAR(50) NULL;
