-- AlterTable
ALTER TABLE `adventures` ADD COLUMN `sunlightTotal` INTEGER NOT NULL DEFAULT 0;

-- 旧档没有累计值。余额和当日计数可能来自同一次采光，取较大值，不要相加。
UPDATE `adventures` SET `sunlightTotal` = GREATEST(`sunlight`, `collected`);

-- AlterTable
ALTER TABLE `plant_instances` ADD COLUMN `dawnEquipped` BOOLEAN NOT NULL DEFAULT false;
