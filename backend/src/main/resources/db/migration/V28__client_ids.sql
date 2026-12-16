-- An id the app gives each workout and meal it adds. When a save's reply is lost
-- (no signal), the app sends it again and the server keeps just one.
ALTER TABLE workout_session ADD COLUMN client_id VARCHAR(36);
ALTER TABLE meal ADD COLUMN client_id VARCHAR(36);

CREATE UNIQUE INDEX uq_workout_session_client_id ON workout_session (user_id, client_id);
CREATE UNIQUE INDEX uq_meal_client_id ON meal (nutrition_log_id, client_id);
