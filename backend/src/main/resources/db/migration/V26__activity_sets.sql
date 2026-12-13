-- Runs, walks, swims and timed holds are logged again, under plain names
-- ("Run", "Plank") with the distance and time in their own columns.
-- Distance moves to meters so swims in yards or meters keep their precision.
ALTER TABLE exercise_set ADD COLUMN distance_meters NUMERIC(9, 1);
UPDATE exercise_set
SET distance_meters = ROUND(distance_miles * 1609.344, 1)
WHERE distance_miles IS NOT NULL;
ALTER TABLE exercise_set DROP COLUMN distance_miles;
