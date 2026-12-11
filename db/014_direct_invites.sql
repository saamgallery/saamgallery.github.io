-- ============================================================
--  014 — the gallery can invite an artist directly from /admin,
--  without an application. The invite is kept as an application
--  row (`invited` true, no browser session), approved at once, so
--  it shows in the Approved list and "Send login link again" works.
-- ============================================================

ALTER TABLE applications ALTER COLUMN session_id DROP NOT NULL;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS invited BOOLEAN NOT NULL DEFAULT false;
