// apply — an artist's application to join the gallery on a package.
// Stored as pending, and emailed to the gallery; approved or declined
// by the `admin` function.

import { notifyGallery } from "../_shared/notify.ts";
import { admin, clientIp, cors, EMAIL, hashIp, json, rateLimited, resolveEnv, resolveSession, text, validToken } from "../_shared/common.ts";

const PLANS = ["free", "unlimited"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json(req, 405, { error: "method" });

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json(req, 400, { error: "json" }); }

  // honeypot: a field people never see. Filled → pretend it worked.
  if (text(body.website, 200)) return json(req, 200, { ok: true });

  if (!validToken(body.token)) return json(req, 400, { error: "token" });
  const plan = text(body.plan, 20);
  const name = text(body.name, 200);
  const email = text(body.email, 320);
  const medium = text(body.medium, 200);
  const based = text(body.based, 200);
  const link = text(body.link, 500);
  const message = text(body.message, 5000);
  if (!PLANS.includes(plan) || !name || !medium || !based || !message || !EMAIL.test(email)) {
    return json(req, 400, { error: "fields" });
  }

  const db = admin();
  const ipHash = await hashIp(clientIp(req));
  const wait = await rateLimited(db, [`apply:${ipHash}`, `apply:sess:${body.token}`], 3, 3600);
  if (wait) return json(req, 429, { error: "rate" }, { "Retry-After": String(wait) });

  const env = resolveEnv(req, body.env);
  const sessionId = await resolveSession(db, req, body.token, env, ipHash);
  const { error } = await db.from("applications").insert({
    env, session_id: sessionId, plan, name, email, medium, based, link, message,
  });
  if (error) return json(req, 500, { error: "store" });

  // Tell the gallery; replying answers the applicant. Approve or decline
  // in /admin. A failed email loses nothing: the row is stored.
  await notifyGallery(env, `New application: ${name}`, [
    `${name} applied to exhibit at SAAM (${plan === "unlimited" ? "Unlimited" : "Free"} package).`,
    "",
    `Email:  ${email}`,
    `Medium: ${medium}`,
    `Based:  ${based}`,
    `Link:   ${link || "(none)"}`,
    "",
    message,
    "",
    "Approve or decline it at " + (env === 1 ? "https://saam.gallery" : "https://staging.saam.gallery") + "/admin.",
  ].join("\n"), email);
  return json(req, 200, { ok: true });
});
