-- ============================================================
--  017 — artists accept the artist terms.
--
--  One row each time an artist accepts a version of the artist terms
--  (ui/comps/artist-terms.js): on the invite's "choose a password" form,
--  or in the studio when they haven't accepted the current version.
--  `version` is ARTIST_TERMS_VERSION (a date, e.g. '2026-12-16'); the
--  `studio` function refuses changes from an artist who has no row for
--  the current version. Kept as the record of what each artist agreed
--  to and when.
-- ============================================================

CREATE TABLE IF NOT EXISTS artist_terms_acceptances (
  id           BIGSERIAL PRIMARY KEY,
  env          SMALLINT    NOT NULL,
  artist_id    BIGINT      NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  version      TEXT        NOT NULL,
  accepted_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  user_id      UUID,                      -- the login that accepted; null: the staging no-login path
  ip_hash      TEXT,
  UNIQUE (artist_id, version)
);

ALTER TABLE artist_terms_acceptances ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON artist_terms_acceptances FROM anon, authenticated;
REVOKE ALL ON SEQUENCE artist_terms_acceptances_id_seq FROM anon, authenticated;
