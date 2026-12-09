-- ============================================================
--  010 — originals and prints, and artists' bank accounts.
--
--  works: a work may sell its original (one; `available` false once
--  sold), prints (`print_price` each, `prints_available` left), both
--  or neither. Every existing work sells its original, as before.
--
--  order_items: each line is the original or a number of prints.
--  mark_order_paid() now marks an original sold, or takes the prints
--  off `prints_available`, and calls the order `oversold` when any
--  line can no longer be filled.
--
--  artist_bank_accounts: where an artist is paid. Private (RLS on, no
--  policies, no grants): only the `studio` function (service role)
--  reads or writes it, and it only ever answers the last four digits.
--  `paystack_subaccount` is for the split payments to come.
-- ============================================================

ALTER TABLE works ADD COLUMN IF NOT EXISTS sell_original    BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE works ADD COLUMN IF NOT EXISTS sell_prints      BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE works ADD COLUMN IF NOT EXISTS print_price      INTEGER NOT NULL DEFAULT 0 CHECK (print_price >= 0);   -- rands
ALTER TABLE works ADD COLUMN IF NOT EXISTS prints_available INTEGER NOT NULL DEFAULT 0 CHECK (prints_available >= 0);

ALTER TABLE order_items ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'original'
  CHECK (kind IN ('original', 'print'));
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0);
-- order_items.price is now the price of one: of the original, or of one print.

CREATE TABLE IF NOT EXISTS artist_bank_accounts (
  id                  BIGSERIAL    PRIMARY KEY,
  env                 SMALLINT     NOT NULL CHECK (env IN (0, 1)),   -- always its artist's
  artist_id           BIGINT       NOT NULL UNIQUE REFERENCES artists(id) ON DELETE CASCADE,
  account_holder      TEXT         NOT NULL,
  bank                TEXT         NOT NULL,
  account_number      TEXT         NOT NULL CHECK (account_number ~ '^[0-9]{6,16}$'),
  account_type        TEXT         NOT NULL CHECK (account_type IN ('cheque', 'savings', 'business')),
  paystack_subaccount TEXT,                                          -- set once split payments are set up
  created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
ALTER TABLE artist_bank_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON artist_bank_accounts FROM anon, authenticated;

-- Settle a successful Paystack charge, once (see 009). Locks the order
-- and its works, checks every line can still be filled — the original
-- unsold, enough prints left — and only then marks the originals sold
-- and takes the prints off the count.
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
  o        orders%ROWTYPE;
  n_lines  INTEGER;
  n_ok     INTEGER;
  verdict  TEXT;
BEGIN
  SELECT * INTO o FROM orders WHERE reference = p_reference FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF o.status <> 'pending' THEN RETURN o.status; END IF;   -- already settled

  IF p_currency <> 'ZAR' OR p_amount <> o.total::BIGINT * 100 THEN
    verdict := 'mismatch';
  ELSE
    PERFORM 1 FROM works w JOIN order_items i ON i.work_id = w.id
      WHERE i.order_id = o.id ORDER BY w.id FOR UPDATE OF w;

    -- one row per (work, kind), quantities summed
    WITH wanted AS (
      SELECT work_id, kind, SUM(quantity) AS qty FROM order_items
        WHERE order_id = o.id GROUP BY work_id, kind
    )
    SELECT COUNT(*),
           COUNT(*) FILTER (WHERE w.id IS NOT NULL AND w.env = o.env AND (
             (q.kind = 'original' AND w.sell_original AND w.available) OR
             (q.kind = 'print' AND w.sell_prints AND w.prints_available >= q.qty)))
      INTO n_lines, n_ok
      FROM wanted q LEFT JOIN works w ON w.id = q.work_id;

    IF n_lines > 0 AND n_ok = n_lines THEN
      UPDATE works SET available = FALSE, updated_at = NOW()
        WHERE id IN (SELECT work_id FROM order_items WHERE order_id = o.id AND kind = 'original');
      UPDATE works w SET prints_available = w.prints_available - q.qty, updated_at = NOW()
        FROM (SELECT work_id, SUM(quantity) AS qty FROM order_items
                WHERE order_id = o.id AND kind = 'print' GROUP BY work_id) q
        WHERE w.id = q.work_id;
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

REVOKE ALL ON FUNCTION mark_order_paid(TEXT, BIGINT, TEXT, BIGINT, BIGINT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
