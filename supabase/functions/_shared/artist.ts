// ============================================================
//  Who is this request acting as? Shared by `studio` and
//  `work-image`.
//
//  With a Supabase Auth access token: the artist row whose user_id
//  matches, in the caller's env. Without one: staging only — the
//  request names the artist (`artist_id`) and only an env 0 row is
//  accepted. Production rows always need the artist's own login.
// ============================================================

import { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { clientIp, hashIp, json, rateLimited, resolveEnv } from "./common.ts";

export const ARTIST_COLS = "id, name, medium, based, instagram, short, bio, " +
  "courier, courier_price, pickup, pickup_price";
export const WORK_COLS = "id, artist_id, title, year, medium, size, price, available, " +
  "sell_original, sell_prints, print_price, prints_available, image, nudity, review";

// The lowest price a work — its original or a print — may be listed at,
// in rands (see the terms).
export const MIN_PRICE = 200;

// What `review` becomes when an artist saves a work. Marked as nudity:
// held for the panel, unless the panel already approved it. Not
// marked: public, except that a rejection stands until the gallery
// clears it (unticking the box does not undo the panel's decision).
export function nextReview(nudity: boolean, current: string | null): string {
  if (nudity) return current === "approved" ? "approved" : "pending";
  return current === "rejected" ? "rejected" : "none";
}

// The version of the artist terms an artist must have accepted before
// the studio changes anything for them: ARTIST_TERMS_VERSION in
// ui/comps/artist-terms.js. Change both together.
export const ARTIST_TERMS_VERSION = "2026-12-16";

// The latest version of the artist terms this artist accepted, or null.
export async function acceptedTerms(db: SupabaseClient, me: Artist): Promise<string | null> {
  const { data } = await db.from("artist_terms_acceptances").select("version")
    .eq("artist_id", me.id).order("accepted_at", { ascending: false }).limit(1).maybeSingle();
  return data?.version ?? null;
}

// The most a delivery option (courier or self pickup) may cost, in rands.
export const MAX_DELIVERY = 20_000;

export type Artist = { id: number; [key: string]: unknown };

// Resolves to the artist and env, or to the error Response to send.
export async function resolveArtist(
  req: Request, db: SupabaseClient, claimedEnv: unknown, artistId: unknown,
): Promise<{ me: Artist; env: number; signedIn: boolean; userId: string | null } | Response> {
  const env = resolveEnv(req, claimedEnv);

  // A publishable key is not a login: only a user's access token counts.
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: auth } = jwt.startsWith("eyJ") ? await db.auth.getUser(jwt) : { data: { user: null } };
  const user = auth?.user;
  if (!user && (env !== 0 || !Number.isInteger(artistId))) return json(req, 401, { error: "auth" });

  const who = user ? user.id : "staging:" + await hashIp(clientIp(req));
  const wait = await rateLimited(db, [`studio:${who}`], 120, 60);
  if (wait) return json(req, 429, { error: "rate" }, { "Retry-After": String(wait) });

  const { data: me } = user
    ? await db.from("artists").select(ARTIST_COLS).eq("user_id", user.id).eq("env", env).maybeSingle()
    : await db.from("artists").select(ARTIST_COLS).eq("id", artistId).eq("env", 0).maybeSingle();
  if (!me) return json(req, 403, { error: "no_artist" });
  return { me, env, signedIn: !!user, userId: user?.id ?? null };
}

// A work, only if it belongs to this artist.
export async function ownWork(db: SupabaseClient, me: Artist, id: unknown) {
  if (!Number.isInteger(id)) return null;
  const { data } = await db.from("works").select(WORK_COLS)
    .eq("id", id).eq("artist_id", me.id).maybeSingle();
  return data;
}

export const BUCKET = "artworks";
