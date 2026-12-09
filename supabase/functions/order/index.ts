// order — a visitor's held works, placed as one order, then paid for on
// Paystack. Prices and availability come from the catalogue, never the
// browser. The order is stored 'pending' under a fresh reference, and the
// answer carries Paystack's authorization_url for the browser to go to;
// Paystack brings the buyer back to return_url?reference=…, where
// `payment` (and, independently, `paystack-webhook`) settles it.
// Freight is not charged here — the gallery invoices it by email.
// An env with no Paystack key yet (production, until the live account is
// verified) keeps the old flow: the order is stored 'invoiced', the answer
// has no authorization_url, and the gallery invoices by email.
//
// The order is `items`: [{ work_id, kind: "original" | "print", qty }].
// A page from before prints sends `work_ids` instead: originals only.

import { admin, allowedOrigin, clientIp, cors, EMAIL, hashIp, json, rateLimited, resolveEnv, resolveSession, text, validToken } from "../_shared/common.ts";
import { initialize, secretKey } from "../_shared/paystack.ts";

type Line = { work_id: number; kind: "original" | "print"; qty: number };

// The order's lines, one per (work, kind), or null when malformed.
function orderLines(body: Record<string, unknown>): Line[] | null {
  const raw = Array.isArray(body.items) ? body.items
    : Array.isArray(body.work_ids) ? body.work_ids.map((id) => ({ work_id: id, kind: "original", qty: 1 }))
    : [];
  const seen = new Set<string>();
  const lines: Line[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    const kind = r?.kind === "print" ? "print" : r?.kind === "original" ? "original" : null;
    const qty = kind === "original" ? 1 : Number(r?.qty);
    if (!kind || !Number.isInteger(r?.work_id) || !Number.isInteger(qty) || qty < 1 || qty > 50) return null;
    const key = `${r.work_id}:${kind}`;
    if (seen.has(key)) return null;
    seen.add(key);
    lines.push({ work_id: r.work_id as number, kind, qty });
  }
  return lines.length >= 1 && lines.length <= 20 ? lines : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json(req, 405, { error: "method" });

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json(req, 400, { error: "json" }); }

  if (text(body.website, 200)) return json(req, 200, { ok: true });   // honeypot

  if (!validToken(body.token)) return json(req, 400, { error: "token" });
  const f = {
    name: text(body.name, 200),
    email: text(body.email, 320),
    address: text(body.address, 500),
    city: text(body.city, 200),
    country: text(body.country, 200),
  };
  if (!f.name || !f.address || !f.city || !f.country || !EMAIL.test(f.email)) {
    return json(req, 400, { error: "fields" });
  }

  const lines = orderLines(body);
  if (!lines) return json(req, 400, { error: "works" });
  const ids = [...new Set(lines.map((l) => l.work_id))];

  const db = admin();
  const ipHash = await hashIp(clientIp(req));
  const wait = await rateLimited(db, [`order:${ipHash}`, `order:sess:${body.token}`], 5, 3600);
  if (wait) return json(req, 429, { error: "rate" }, { "Retry-After": String(wait) });

  const env = resolveEnv(req, body.env);
  const payable = secretKey(env) !== "";

  // where Paystack sends the buyer back: this site, on the caller's own origin
  let returnUrl: URL | null = null;
  if (payable) {
    try { returnUrl = new URL(text(body.return_url, 500)); } catch { return json(req, 400, { error: "return_url" }); }
    const origin = req.headers.get("origin") ?? "";
    if (returnUrl.origin !== origin || !allowedOrigin(origin)) return json(req, 400, { error: "return_url" });
    returnUrl.search = "";
    returnUrl.hash = "";
  }
  const { data: works, error: worksError } = await db.from("works")
    .select("id, title, price, available, sell_original, sell_prints, print_price, prints_available")
    .in("id", ids).eq("env", env);
  if (worksError) return json(req, 500, { error: "store" });

  const byId = new Map(works!.map((w) => [w.id, w]));
  const unavailable = lines.filter((l) => {
    const w = byId.get(l.work_id);
    if (!w) return true;
    return l.kind === "print"
      ? !w.sell_prints || w.prints_available < l.qty
      : !w.sell_original || !w.available;
  }).map((l) => l.work_id);
  if (unavailable.length) return json(req, 409, { error: "unavailable", work_ids: [...new Set(unavailable)] });

  const items = lines.map((l) => {
    const w = byId.get(l.work_id)!;
    return { work_id: w.id, title: w.title, kind: l.kind, quantity: l.qty,
             price: l.kind === "print" ? w.print_price : w.price };
  });

  const sessionId = await resolveSession(db, req, body.token, env, ipHash);
  const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  const reference = payable ? `saam-${env}-${crypto.randomUUID()}` : null;

  const { data: order, error } = await db.from("orders")
    .insert({ env, session_id: sessionId, ...f, total, status: payable ? "pending" : "invoiced", reference })
    .select("id").single();
  if (error) return json(req, 500, { error: "store" });

  const { error: itemsError } = await db.from("order_items").insert(
    items.map((i) => ({ order_id: order.id, ...i })),
  );
  if (itemsError) {
    await db.from("orders").delete().eq("id", order.id);
    return json(req, 500, { error: "store" });
  }
  if (!payable || !returnUrl || !reference) return json(req, 200, { ok: true, order_id: order.id, total });

  const pay = await initialize(env, {
    email: f.email, amountCents: total * 100, reference, callbackUrl: returnUrl.href, orderId: order.id,
  });
  if (!pay.ok || typeof pay.data.authorization_url !== "string") {
    await db.from("orders").delete().eq("id", order.id);
    return json(req, 502, { error: "payment" });
  }
  return json(req, 200, {
    ok: true, order_id: order.id, total, reference, authorization_url: pay.data.authorization_url,
  });
});
