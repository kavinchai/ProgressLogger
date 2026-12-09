-- Bodyweight sets (pull-ups, dips, leg raises). weight_lbs keeps the total used
-- (the lifter's body weight that day plus any extra); added_weight_lbs is the
-- extra (a dip belt), null when there is none.
ALTER TABLE exercise_set ADD COLUMN bodyweight BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE exercise_set ADD COLUMN added_weight_lbs DECIMAL(6, 1);

-- Before this, a bodyweight set was logged with a weight of 0.
UPDATE exercise_set
SET bodyweight = TRUE
WHERE weight_lbs = 0
  AND distance_miles IS NULL
  AND duration_seconds IS NULL;
