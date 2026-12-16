-- ============================================================
--  018 — buyers accept the terms and conditions at checkout.
--
--  `terms_version` is the TERMS_VERSION (ui/comps/terms.js) the buyer
--  ticked "I accept the terms and conditions" for, sent by checkout
--  with the order: the record of which terms each sale was made under.
--  Null: an order from a page from before the checkbox.
-- ============================================================

ALTER TABLE orders ADD COLUMN IF NOT EXISTS terms_version TEXT;
