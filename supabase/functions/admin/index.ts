// admin — the gallery's own desk: applications, approved or declined.
//
// Only a signed-in login listed in `gallery_admins` (db/013) gets in.
// Approving an application:
//   1. sends Supabase Auth's invite email (through the project's custom
//      SMTP, the gallery's Google Workspace mailbox). Its link opens
//      /studio, where the artist chooses their own password. If the
//      email already has a login, a "choose a new password" link is
//      sent instead, and that login is used;
//   2. makes the artists row, linked to that login, from the
//      application (name, medium, based, and Instagram where the link
//      is one). It stays off the public roster until it has a work;
//   3. records the decision on the application.
// Nobody at the gallery ever sees or sets an artist's password.
//
// Actions: me, applications, approve {id}, decline {id},
//          send_link {id} (the invite or password link again),
//          invite {name, email, plan, medium, based}: an artist the
//          gallery asks itself, with no application. It's kept as an
//          application row (invited, approved at once), so it's listed
//          and its link can be sent again.

import { SupabaseClient, User } from "npm:@supabase/supabase-js@2";
import { admin, cors, EMAIL, json, rateLimited, resolveEnv, text } from "../_shared/common.ts";

const SITES: Record<number, string> = { 0: "https://staging.saam.gallery", 1: "https://saam.gallery" };
const LINK_ORIGINS = ["https://staging.saam.gallery", "https://saam.gallery", "https://www.saam.gallery",
                      "https://saamgallery.github.io", "http://localhost:5500", "http://127.0.0.1:5500"];

const APP_COLS = "id, plan, name, email, medium, based, link, message, created_at, status, decided_at, artist_id, invited";

// Where the email's link lands: the studio of the site the admin is
// using (the page sends its own studio address as `link_to`), or the
// env's site. It must also be in Supabase Auth's Redirect URLs.
function studioUrl(body: Record<string, unknown>, env: number): string {
  try {
    const u = new URL(String(body.link_to ?? ""));
    if (LINK_ORIGINS.includes(u.origin) && u.pathname.endsWith("/studio") && !u.search && !u.hash) return u.href;
  } catch { /* fall through */ }
  return SITES[env] + "/studio";
}

// "@handle" when the application's link is an Instagram profile.
function instagramOf(link: string): string {
  const m = link.trim().match(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([A-Za-z0-9._]{1,30})\/?(?:[?#].*)?$/i)
         ?? link.trim().match(/^@([A-Za-z0-9._]{1,30})$/);
  return m ? "@" + m[1] : "";
}

// Email the artist a way in. A new email gets an invite; an email
// that already has a login gets a password link (an invite again,
// if they never accepted the first). Answers the login's id.
async function sendLink(db: SupabaseClient, email: string, name: string, redirectTo: string)
  : Promise<{ userId: string; sent: "invite" | "reset" } | { error: string }> {
  const { data: existing } = await db.rpc("auth_user_id", { p_email: email });
  if (!existing) {
    const { data, error } = await db.auth.admin.inviteUserByEmail(email, { redirectTo, data: { name } });
    if (error || !data.user) return { error: error?.message ?? "invite failed" };
    return { userId: data.user.id, sent: "invite" };
  }
  const { data: got } = await db.auth.admin.getUserById(existing as string);
  const user = got?.user as User | undefined;
  if (user && !user.email_confirmed_at && !user.last_sign_in_at) {
    const { error } = await db.auth.admin.inviteUserByEmail(email, { redirectTo, data: { name } });
    if (!error) return { userId: existing as string, sent: "invite" };
  }
  const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) return { error: error.message };
  return { userId: existing as string, sent: "reset" };
}

// deno-lint-ignore no-explicit-any
type App = Record<string, any>;

// Approve: send the way in, make (or find) the artist, record it.
// Answers the stored application and what was sent, or an error Response.
async function approve(
  req: Request, db: SupabaseClient, body: Record<string, unknown>, env: number, app: App,
  decided: Record<string, unknown>,
): Promise<{ application: App; sent: string } | Response> {
  const sent = await sendLink(db, app.email, app.name, studioUrl(body, env));
  if ("error" in sent) {
    console.error("approve: email failed:", sent.error);
    return json(req, 502, { error: "email", detail: sent.error });
  }

  // The artist for this login in this env: theirs already, or new.
  let { data: artist } = await db.from("artists").select("id")
    .eq("user_id", sent.userId).eq("env", env).maybeSingle();
  if (!artist) {
    const made = await db.from("artists").insert({
      env, user_id: sent.userId, name: app.name, medium: app.medium, based: app.based,
      instagram: instagramOf(app.link),
    }).select("id").single();
    if (made.error) return json(req, 500, { error: "artist" });
    artist = made.data;
  }

  const { data, error } = await db.from("applications")
    .update({ status: "approved", artist_id: artist!.id, ...decided })
    .eq("id", app.id).select(APP_COLS).single();
  if (error) return json(req, 500, { error: "store" });
  return { application: data, sent: sent.sent };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json(req, 405, { error: "method" });

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json(req, 400, { error: "json" }); }

  const db = admin();
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: auth } = jwt.startsWith("eyJ") ? await db.auth.getUser(jwt) : { data: { user: null } };
  const user = auth?.user;
  if (!user) return json(req, 401, { error: "auth" });
  const { data: isAdmin } = await db.from("gallery_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (!isAdmin) return json(req, 403, { error: "not_admin" });

  const wait = await rateLimited(db, [`admin:${user.id}`], 60, 60);
  if (wait) return json(req, 429, { error: "rate" }, { "Retry-After": String(wait) });

  const env = resolveEnv(req, body.env);
  const action = body.action;

  if (action === "me") return json(req, 200, { email: user.email, env });

  if (action === "applications") {
    const { data, error } = await db.from("applications").select(APP_COLS)
      .eq("env", env).order("created_at", { ascending: false }).limit(300);
    if (error) return json(req, 500, { error: "load" });
    return json(req, 200, { applications: data });
  }

  const decided = { decided_at: new Date().toISOString(), decided_by: user.id };

  if (action === "invite") {
    const name = text(body.name, 200);
    const email = text(body.email, 320).toLowerCase();
    const plan = body.plan === "unlimited" ? "unlimited" : "free";
    if (!name || !EMAIL.test(email)) return json(req, 400, { error: "fields" });
    const { data: made, error } = await db.from("applications").insert({
      env, session_id: null, invited: true, plan, name, email,
      medium: text(body.medium, 200), based: text(body.based, 200), link: "", message: "",
    }).select(APP_COLS).single();
    if (error) return json(req, 500, { error: "store" });
    const done = await approve(req, db, body, env, made, decided);
    if (done instanceof Response) {
      await db.from("applications").delete().eq("id", made.id);   // nothing was sent: no trace
      return done;
    }
    return json(req, 200, done);
  }

  if (!Number.isInteger(body.id)) return json(req, 400, { error: "id" });
  const { data: app } = await db.from("applications").select(APP_COLS)
    .eq("id", body.id).eq("env", env).maybeSingle();
  if (!app) return json(req, 404, { error: "not_found" });

  if (action === "decline") {
    if (app.status === "approved") return json(req, 409, { error: "approved" });
    const { data, error } = await db.from("applications").update({ status: "declined", ...decided })
      .eq("id", app.id).select(APP_COLS).single();
    if (error) return json(req, 500, { error: "store" });
    return json(req, 200, { application: data });
  }

  if (action === "approve") {
    if (app.status === "approved") return json(req, 409, { error: "approved" });
    const done = await approve(req, db, body, env, app, decided);
    return done instanceof Response ? done : json(req, 200, done);
  }

  if (action === "send_link") {
    if (app.status !== "approved") return json(req, 409, { error: "not_approved" });
    const sent = await sendLink(db, app.email, app.name, studioUrl(body, env));
    if ("error" in sent) return json(req, 502, { error: "email", detail: sent.error });
    return json(req, 200, { application: app, sent: sent.sent });
  }

  return json(req, 400, { error: "action" });
});
