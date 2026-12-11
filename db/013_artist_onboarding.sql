-- ============================================================
--  013 — joining the gallery: an application is approved (or
--  declined) in /admin, and approval invites the artist.
--
--  The `admin` function, for a login listed in gallery_admins, sends
--  Supabase Auth's invite email (the artist chooses their own
--  password), makes the artists row linked to that login, and records
--  the decision here. Nobody ever handles an artist's password.
-- ============================================================

ALTER TABLE applications
  ADD COLUMN IF NOT EXISTS status     TEXT NOT NULL DEFAULT 'pending'
                                      CHECK (status IN ('pending', 'approved', 'declined')),
  ADD COLUMN IF NOT EXISTS decided_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS decided_by UUID,          -- the admin's auth user
  ADD COLUMN IF NOT EXISTS artist_id  BIGINT REFERENCES artists(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS applications_status_idx ON applications (env, status, created_at DESC);

-- Logins that may use /admin. Add one with:
--   INSERT INTO gallery_admins (user_id)
--   SELECT id FROM auth.users WHERE email = 'you@saam.gallery';
CREATE TABLE IF NOT EXISTS gallery_admins (
  user_id    UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE gallery_admins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON gallery_admins FROM anon, authenticated;

-- The auth user with this email, if any: approving someone who
-- already has a login (say, re-approved after a decline) links that
-- login instead of inviting again. Service role only.
CREATE OR REPLACE FUNCTION auth_user_id(p_email TEXT) RETURNS UUID
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT id FROM auth.users WHERE lower(email) = lower(p_email) LIMIT 1;
$$;
REVOKE ALL ON FUNCTION auth_user_id(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION auth_user_id(TEXT) TO service_role;

-- One login is one artist per env.
CREATE UNIQUE INDEX IF NOT EXISTS artists_user_env ON artists (user_id, env) WHERE user_id IS NOT NULL;
