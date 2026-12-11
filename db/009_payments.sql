-- ============================================================
--  009 — Paystack payments on orders.
--  The `order` function stores an order as 'pending' under a fresh
--  Paystack `reference` and sends the buyer to Paystack to pay for
--  the works (freight is still invoiced separately, by email). The
--  order is settled by `mark_order_paid()`, which both the
--  `paystack-webhook` function (charge.success) and the `payment`
--  function (the buyer's return from Paystack) call — whichever
--  comes first; the other is a no-op.
--
--  status:
--    invoiced  placed before payments existed; the gallery invoiced it
--    pending   waiting for Paystack (abandoned checkouts stay here)
--    paid      paid in full; its works are now marked sold
--    oversold  paid, but a work was sold or deleted first — refund it
--    mismatch  Paystack reported a different amount or currency — look
-- ============================================================

ALTER TABLE orders ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending'
  CHECK (status IN ('invoiced', 'pending', 'paid', 'oversold', 'mismatch'));
ALTER TABLE orders ADD COLUMN IF NOT EXISTS reference   TEXT UNIQUE;   -- Paystack reference, set by `order`
ALTER TABLE orders ADD COLUMN IF NOT EXISTS paystack_id BIGINT;        -- Paystack's transaction id
ALTER TABLE orders ADD COLUMN IF NOT EXISTS paid_cents  BIGINT;        -- amount Paystack charged, in cents
ALTER TABLE orders ADD COLUMN IF NOT EXISTS fees_cents  BIGINT;        -- Paystack's fee, in cents
ALTER TABLE orders ADD COLUMN IF NOT EXISTS channel     TEXT;          -- card, eft, …
ALTER TABLE orders ADD COLUMN IF NOT EXISTS paid_at     TIMESTAMPTZ;

-- Orders from before this migration were invoiced by email. Every
-- order placed since carries a reference, so re-running is harmless.
UPDATE orders SET status = 'invoiced' WHERE reference IS NULL AND status = 'pending';

CREATE INDEX IF NOT EXISTS orders_status_idx ON orders (status) WHERE status IN ('oversold', 'mismatch');

-- Settle a successful Paystack charge, once. Locks the order and its
-- works so two notifications for one order, or two orders for one
-- work, can't both win. Returns the order's status afterwards, or
-- NULL when the reference is unknown.
CREATE OR REPLACE FUNCTION mark_order_paid(
  p_reference   TEXT,
  p_amount      BIGINT,        -- cents, as Paystack reports it
  p_currency    TEXT,
  p_paystack_id BIGINT,
  p_fees        BIGINT,
  p_channel     TEXT,
  p_paid_at     TIMESTAMPTZ
) RETURNS TEXT
LANGUAGE plpgsql AS $$
DECLARE
  o       orders%ROWTYPE;
  n_items INTEGER;
  n_free  INTEGER;
  verdict TEXT;
BEGIN
  SELECT * INTO o FROM orders WHERE reference = p_reference FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF o.status <> 'pending' THEN RETURN o.status; END IF;   -- already settled

  IF p_currency <> 'ZAR' OR p_amount <> o.total::BIGINT * 100 THEN
    verdict := 'mismatch';
  ELSE
    PERFORM 1 FROM works w JOIN order_items i ON i.work_id = w.id
      WHERE i.order_id = o.id ORDER BY w.id FOR UPDATE OF w;
    SELECT COUNT(*), COUNT(w.id) FILTER (WHERE w.available AND w.env = o.env)
      INTO n_items, n_free
      FROM order_items i LEFT JOIN works w ON w.id = i.work_id
      WHERE i.order_id = o.id;
    IF n_items > 0 AND n_free = n_items THEN
      UPDATE works SET available = FALSE, updated_at = NOW()
        WHERE id IN (SELECT work_id FROM order_items WHERE order_id = o.id);
      verdict := 'paid';
    ELSE
      verdict := 'oversold';
    END IF;
  END IF;

  UPDATE orders SET status = verdict, paystack_id = p_paystack_id, paid_cents = p_amount,
                    fees_cents = p_fees, channel = p_channel, paid_at = COALESCE(p_paid_at, NOW())
    WHERE id = o.id;
  RETURN verdict;
END $$;

-- Only the functions (service role) settle orders.
REVOKE ALL ON FUNCTION mark_order_paid(TEXT, BIGINT, TEXT, BIGINT, BIGINT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
