-- ============================================================
--  012 — a record of every change to an artist's payout account.
--
--  The `studio` function writes a row each time an artist saves bank
--  details, and emails the gallery (see _shared/notify.ts): a stolen
--  login could otherwise redirect payouts unseen. Only the bank and the
--  last four digits are kept here, never a whole account number.
-- ============================================================

CREATE TABLE IF NOT EXISTS bank_account_changes (
  id           BIGSERIAL PRIMARY KEY,
  env          SMALLINT    NOT NULL,
  artist_id    BIGINT      NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  changed_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  old_bank     TEXT,
  old_last4    TEXT,
  new_bank     TEXT        NOT NULL,
  new_last4    TEXT        NOT NULL,
  account_holder TEXT      NOT NULL,
  signed_in    BOOLEAN     NOT NULL,      -- false: the staging no-login path
  ip_hash      TEXT,
  connected    BOOLEAN     NOT NULL,      -- Paystack subaccount made
  notified     BOOLEAN     NOT NULL       -- the gallery's email was sent
);

CREATE INDEX IF NOT EXISTS bank_account_changes_artist ON bank_account_changes (artist_id, changed_at DESC);

ALTER TABLE bank_account_changes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON bank_account_changes FROM anon, authenticated;
REVOKE ALL ON SEQUENCE bank_account_changes_id_seq FROM anon, authenticated;
