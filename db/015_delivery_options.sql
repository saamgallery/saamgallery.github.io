-- ============================================================
--  015 — delivery options: how an artist's buyers get their work.
--
--  artists: an artist offers courier delivery, self pickup (the buyer
--  collects from the artist), or both, each at its own price in rands
--  (0 is free). At least one is always offered. Every existing artist
--  keeps what they had: courier, included in the price (R0).
--  The four columns are public: checkout shows them.
--
--  orders: the buyer chooses one option per artist on the order.
--  `delivery` is [{ artist_id, method, price, city? }] (city: a
--  pickup's, the artist's `based`), snapshot at order time, and `delivery_total` their sum. `total` now includes it.
--  An order that is only collected has no shipping address ('').
-- ============================================================

ALTER TABLE artists ADD COLUMN IF NOT EXISTS courier       BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE artists ADD COLUMN IF NOT EXISTS courier_price INTEGER NOT NULL DEFAULT 0 CHECK (courier_price >= 0);  -- rands
ALTER TABLE artists ADD COLUMN IF NOT EXISTS pickup        BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE artists ADD COLUMN IF NOT EXISTS pickup_price  INTEGER NOT NULL DEFAULT 0 CHECK (pickup_price >= 0);   -- rands

DO $$ BEGIN
  ALTER TABLE artists ADD CONSTRAINT artists_delivery_offered CHECK (courier OR pickup);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

GRANT SELECT (courier, courier_price, pickup, pickup_price) ON artists TO anon, authenticated;

ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery       JSONB;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_total INTEGER NOT NULL DEFAULT 0 CHECK (delivery_total >= 0);  -- rands
