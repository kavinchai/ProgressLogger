-- ============================================================
--  V25 — Push notifications
--
--  device_token:   one row per iPhone that allowed notifications.
--                  A token belongs to whoever signed in on that
--                  phone last; sandbox is true for Xcode builds,
--                  which use Apple's test push server.
--  notify_friends: the Settings switch for friend invites and
--                  acceptances.
-- ============================================================

CREATE TABLE device_token (
    id            BIGSERIAL     PRIMARY KEY,
    user_id       BIGINT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token         VARCHAR(200)  NOT NULL UNIQUE,
    sandbox       BOOLEAN       NOT NULL DEFAULT FALSE,
    created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    last_seen_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_device_token_user ON device_token (user_id);

ALTER TABLE users ADD COLUMN notify_friends BOOLEAN NOT NULL DEFAULT TRUE;
