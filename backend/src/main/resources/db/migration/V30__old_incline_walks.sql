-- Older incline walks were logged as a lift (1 rep at 0 lbs) with every number in
-- the name: "Incline Walk (25 min, 3.0 mph, 12% incline)". Each becomes Incline Walk
-- with its time, distance (time x speed) and incline in their own columns.
UPDATE exercise_set AS s
SET exercise_name = 'Incline Walk',
    duration_seconds = n.minutes * 60,
    distance_meters = ROUND(n.minutes / 60.0 * n.mph * 1609.344, 1),
    incline_percent = n.incline,
    reps = 0,
    weight_lbs = 0,
    bodyweight = FALSE,
    added_weight_lbs = NULL
FROM (
    SELECT id, m[1]::INTEGER AS minutes, m[2]::NUMERIC AS mph, m[3]::NUMERIC AS incline
    FROM (
        SELECT id,
               regexp_match(
                   exercise_name,
                   '^Incline Walk \(([0-9]{1,3}) min, ([0-9]{1,2}(?:\.[0-9]+)?) mph, ([0-9]{1,2}(?:\.[0-9]+)?)% incline\)$',
                   'i') AS m
        FROM exercise_set
    ) AS old
    WHERE m IS NOT NULL
) AS n
WHERE s.id = n.id;
