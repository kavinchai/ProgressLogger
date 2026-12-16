-- An incline walk's treadmill incline, in percent. Its speed isn't stored: it
-- comes from the distance and time.
ALTER TABLE exercise_set ADD COLUMN incline_percent NUMERIC(4, 1);
