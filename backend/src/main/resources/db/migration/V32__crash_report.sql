-- Crashes already emailed, so each is emailed once per app version. Only a
-- hash of the crash is kept: nothing about whose phone it came from.
CREATE TABLE crash_report (
    fingerprint CHAR(64)    PRIMARY KEY,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
