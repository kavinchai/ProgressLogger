-- ============================================================
--  V23 — Friends
--
--  Community becomes friends-only: the leaderboard and calendar
--  show you and the people you've added.
--
--  friendship:  one row per pair. PENDING is an invite from
--               requester to addressee (it lapses after 30 days);
--               ACCEPTED means friends both ways. A decline
--               deletes the row. requester_seen is whether the
--               inviter has seen that it was accepted (the bell).
--  user_block:  the blocked person can't find or invite the blocker.
--  user_report: a report about a user; the reporter also blocks them.
--
--  The sharing switches now mean "show to friends", so they start
--  on for everyone.
-- ============================================================

CREATE TABLE friendship (
    id              BIGSERIAL    PRIMARY KEY,
    requester_id    BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    addressee_id    BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status          VARCHAR(10)  NOT NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    accepted_at     TIMESTAMPTZ,
    requester_seen  BOOLEAN      NOT NULL DEFAULT FALSE,
    CHECK (requester_id <> addressee_id),
    CHECK (status IN ('PENDING', 'ACCEPTED'))
);

CREATE UNIQUE INDEX uq_friendship_pair
    ON friendship (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id));
CREATE INDEX idx_friendship_addressee ON friendship (addressee_id);

CREATE TABLE user_block (
    id          BIGSERIAL    PRIMARY KEY,
    blocker_id  BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    blocked_id  BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    UNIQUE (blocker_id, blocked_id)
);

CREATE INDEX idx_user_block_blocked ON user_block (blocked_id);

CREATE TABLE user_report (
    id           BIGSERIAL    PRIMARY KEY,
    reporter_id  BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reported_id  BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason       VARCHAR(60)  NOT NULL,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

UPDATE users SET share_data = TRUE, share_calendar = TRUE;
ALTER TABLE users ALTER COLUMN share_data SET DEFAULT TRUE;
ALTER TABLE users ALTER COLUMN share_calendar SET DEFAULT TRUE;
