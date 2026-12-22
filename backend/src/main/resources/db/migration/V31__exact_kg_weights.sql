-- Weights are stored in lbs. One decimal can't hold a weight typed in kg:
-- 22.25 kg is 49.05 lbs, and 49.1 would read back as 22.27 kg.
ALTER TABLE exercise_set
    ALTER COLUMN weight_lbs TYPE NUMERIC(7, 2),
    ALTER COLUMN added_weight_lbs TYPE NUMERIC(7, 2);
ALTER TABLE weight_log ALTER COLUMN weight_lbs TYPE NUMERIC(6, 2);
