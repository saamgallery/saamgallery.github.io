-- ============================================================
--  016 — artists are emailed their part of each paid order.
--
--  `artists_notified_at` is set once, when the first of `payment` and
--  `paystack-webhook` to see the order paid claims it, so each artist
--  is emailed once however many times the order is settled.
-- ============================================================

ALTER TABLE orders ADD COLUMN IF NOT EXISTS artists_notified_at TIMESTAMPTZ;

-- Orders settled before this have had their sale handled: mark them, so
-- a late Paystack retry for one never emails an artist about an old sale.
UPDATE orders SET artists_notified_at = COALESCE(paid_at, NOW())
  WHERE status <> 'pending' AND artists_notified_at IS NULL;
