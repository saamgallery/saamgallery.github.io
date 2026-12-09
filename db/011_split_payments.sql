-- ============================================================
--  011 — Paystack split payments.
--
--  artist_bank_accounts: `bank_code` is Paystack's code for the bank
--  (from its bank list), which a subaccount needs. When the `studio`
--  function saves an account it creates the artist's Paystack
--  subaccount (`paystack_subaccount`) and keeps what Paystack says of
--  it: whether it verified the account and the holder's name on file.
--
--  orders: `split` is the split sent to Paystack with the order — one
--  { subaccount, artist_id, share } per artist paid out automatically,
--  `share` in cents. Null when no artist on the order had a subaccount.
-- ============================================================

ALTER TABLE artist_bank_accounts ADD COLUMN IF NOT EXISTS bank_code             TEXT;
ALTER TABLE artist_bank_accounts ADD COLUMN IF NOT EXISTS paystack_verified     BOOLEAN;
ALTER TABLE artist_bank_accounts ADD COLUMN IF NOT EXISTS paystack_account_name TEXT;

ALTER TABLE orders ADD COLUMN IF NOT EXISTS split JSONB;
