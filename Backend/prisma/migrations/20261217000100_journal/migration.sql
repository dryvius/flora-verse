ALTER TABLE assets ADD COLUMN draft BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE plant_instances ADD COLUMN campSlot INTEGER NULL,
  ADD COLUMN growthBonusSeconds INTEGER NOT NULL DEFAULT 0,
  ADD UNIQUE INDEX plant_instances_ownerUserId_campSlot_key(ownerUserId, campSlot);
