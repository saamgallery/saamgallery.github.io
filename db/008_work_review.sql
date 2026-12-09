-- ============================================================
--  008 — nudity review. An artist marks a work that contains
--  nudity; it is held for the independent panel (`review` =
--  'pending') and is not public until the panel sets 'approved'
--  (or 'rejected'). Works without nudity stay 'none', public as
--  before. The `studio` and `work-image` functions set `review`;
--  the panel sets it by hand, e.g.
--
--    UPDATE works SET review = 'approved' WHERE id = 123;
-- ============================================================

ALTER TABLE works ADD COLUMN IF NOT EXISTS nudity BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE works ADD COLUMN IF NOT EXISTS review TEXT NOT NULL DEFAULT 'none'
  CHECK (review IN ('none', 'pending', 'approved', 'rejected'));
CREATE INDEX IF NOT EXISTS works_review_idx ON works (review) WHERE review IN ('pending', 'rejected');

-- The public (publishable key) sees only works not held back. The
-- functions use the service role and still see every row.
DROP POLICY IF EXISTS "public read" ON works;
CREATE POLICY "public read" ON works FOR SELECT TO anon, authenticated
  USING (review IN ('none', 'approved'));
