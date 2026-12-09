-- ============================================================
--  007 — applications: an artist asking to join, on a package.
--  Private (RLS-on, no policies); written by the `apply` function.
-- ============================================================

CREATE TABLE IF NOT EXISTS applications (
  id             BIGSERIAL    PRIMARY KEY,
  env            SMALLINT     NOT NULL CHECK (env IN (0, 1)),
  session_id     BIGINT       NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  plan           TEXT         NOT NULL CHECK (plan IN ('free', 'unlimited')),
  name           TEXT         NOT NULL,
  email          TEXT         NOT NULL,
  medium         TEXT         NOT NULL,   -- e.g. "Oil on linen"
  based          TEXT         NOT NULL,   -- where the artist works from
  link           TEXT         NOT NULL DEFAULT '',   -- portfolio or Instagram
  message        TEXT         NOT NULL,   -- about the work
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
ALTER TABLE applications ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS applications_created_at_idx ON applications (created_at DESC);
CREATE INDEX IF NOT EXISTS applications_session_id_idx ON applications (session_id);
