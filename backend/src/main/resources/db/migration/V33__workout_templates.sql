-- Each user's workout templates, in order: [{"name": "Push", "exercises": ["Bench Press", …]}].
-- No row until they're first loaded, which starts them off with Push, Pull and Legs.
CREATE TABLE workout_templates (
    user_id    BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    templates  TEXT   NOT NULL
);
