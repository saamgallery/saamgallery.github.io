// enquiry — an enquiry about one work, or about an artist's studio.
// Stored, then emailed to the artist at their studio login's email
// (_shared/notify.ts); replying answers the collector. An artist with
// no login yet (staging's test artists) has it sent to the gallery.

import { notifyGallery, sendEmail } from "../_shared/notify.ts";
import { admin, clientIp, cors, EMAIL, hashIp, json, rateLimited, resolveEnv, resolveSession, text, validToken } from "../_shared/common.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json(req, 405, { error: "method" });

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json(req, 400, { error: "json" }); }

  // honeypot: a field people never see. Filled → pretend it worked.
  if (text(body.website, 200)) return json(req, 200, { ok: true });

  if (!validToken(body.token)) return json(req, 400, { error: "token" });
  const name = text(body.name, 200);
  const email = text(body.email, 320);
  const message = text(body.message, 5000);
  if (!name || !message || !EMAIL.test(email)) return json(req, 400, { error: "fields" });

  const db = admin();
  const ipHash = await hashIp(clientIp(req));
  const wait = await rateLimited(db, [`enquiry:${ipHash}`, `enquiry:sess:${body.token}`], 5, 600);
  if (wait) return json(req, 429, { error: "rate" }, { "Retry-After": String(wait) });

  const env = resolveEnv(req, body.env);

  // The subject is built here from the catalogue (this env's), not taken from the browser.
  let workId: number | null = null;
  let artistId: number | null = null;
  let subject = "";
  let about = "";
  let artistUser: string | null = null;
  if (Number.isInteger(body.work_id)) {
    const { data: w } = await db.from("works").select("id, title, year, medium, size, artist_id, artists(name, user_id)")
      .eq("id", body.work_id).eq("env", env).maybeSingle();
    if (!w) return json(req, 400, { error: "work" });
    workId = w.id; artistId = w.artist_id;
    // deno-lint-ignore no-explicit-any
    artistUser = (w as any).artists?.user_id ?? null;
    subject = `${w.title} — ${(w as any).artists?.name ?? ""}`;
    about = [w.title, w.year, w.medium, w.size].filter(Boolean).join(", ");
  } else if (Number.isInteger(body.artist_id)) {
    const { data: a } = await db.from("artists").select("id, name, user_id").eq("id", body.artist_id).eq("env", env).maybeSingle();
    if (!a) return json(req, 400, { error: "artist" });
    artistId = a.id;
    artistUser = a.user_id;
    subject = `Studio enquiry — ${a.name}`;
    about = "your work in general";
  } else {
    return json(req, 400, { error: "subject" });
  }

  const sessionId = await resolveSession(db, req, body.token, env, ipHash);
  const { error } = await db.from("enquiries").insert({
    env, session_id: sessionId, work_id: workId, artist_id: artistId, subject, name, email, message,
  });
  if (error) return json(req, 500, { error: "store" });

  // To the artist; replying answers the collector. A failed email
  // loses nothing: the enquiry is stored.
  const mailBody = [
    `${name} <${email}> sent an enquiry through SAAM about ${about}:`,
    "",
    message,
    "",
    "Reply to this email to answer them directly.",
  ].join("\n");
  let artistEmail = "";
  if (artistUser) {
    const { data } = await db.auth.admin.getUserById(artistUser);
    artistEmail = data?.user?.email ?? "";
  }
  if (artistEmail) await sendEmail(env, artistEmail, `Enquiry: ${subject}`, mailBody, email);
  else await notifyGallery(env, `Enquiry (artist has no login): ${subject}`, mailBody, email);
  return json(req, 200, { ok: true });
});
