// order — a visitor's held works, placed as one order, then paid for on
// Paystack. Prices and availability come from the catalogue, never the
// browser. The order is stored 'pending' under a fresh reference, and the
// answer carries Paystack's authorization_url for the browser to go to;
// Paystack brings the buyer back to return_url?reference=…, where
// `payment` (and, independently, `paystack-webhook`) settles it.
// Delivery: each artist offers courier, self pickup or both, each at its
// own price (artists.courier_price / pickup_price, rands, 0 for free),
// charged once per artist on the order. The buyer's choice comes as
// `delivery`: { "<artist_id>": "courier" | "pickup" }; an artist left out
// (a page from before delivery options) gets their first option, courier
// where offered. A choice the artist doesn't offer: 400 { error: "delivery" }.
// Only an order with a courier on it needs the shipping address.
// An env with no Paystack key yet (production, until the live account is
// approved) takes no orders at all: 503 { error: "not_live" }.
//
// The order is `items`: [{ work_id, kind: "original" | "print", qty }].
// A page from before prints sends `work_ids` instead: originals only.
//
// `{ action: "status" }` answers only { payable }: whether this env takes
// card payment yet.
//
// Split payments: each artist on the order gets their lines' total less
// SAAM's commission, settled by Paystack straight to their subaccount
// (made here if the account predates it). SAAM never takes an artist's
// share to pay on by hand: a work whose artist has no connected payout
// account can't be bought (409 { error: "no_payout", work_ids }), and a
// split Paystack refuses fails the order. The split is stored on it.

import { admin, allowedOrigin, clientIp, cors, EMAIL, hashIp, json, rateLimited, resolveEnv, resolveSession, text, validToken } from "../_shared/common.ts";
import { buildSplit, COMMISSION, ensureSubaccount, initialize, secretKey, SplitShare } from "../_shared/paystack.ts";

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

type Artist = {
  id: number; name: string; based: string;
  courier: boolean; courier_price: number; pickup: boolean; pickup_price: number;
};
// `city`, for a pickup only: where the buyer collects — the artist's
// Based in at order time.
type Delivery = { artist_id: number; method: "courier" | "pickup"; price: number; city?: string };

// The delivery for each artist on the order, or null when the buyer chose
// an option the artist doesn't offer.
function deliveries(artists: Artist[], chosen: unknown): Delivery[] | null {
  const want = (chosen && typeof chosen === "object" ? chosen : {}) as Record<string, unknown>;
  const out: Delivery[] = [];
  for (const a of artists) {
    const method = want[String(a.id)] ?? (a.courier ? "courier" : "pickup");
    if (method === "courier" && a.courier) out.push({ artist_id: a.id, method, price: a.courier_price });
    else if (method === "pickup" && a.pickup) out.push({ artist_id: a.id, method, price: a.pickup_price, city: a.based ?? "" });
    else return null;
  }
  return out;
}

// Each artist's share of the order — their lines less the commission,
// plus their delivery fee in full — and the artists who have no Paystack
// subaccount (none can be made for them).
async function artistShares(
  // deno-lint-ignore no-explicit-any
  db: any, env: number, lines: { artist_id: number; cents: number }[], delivery: Delivery[],
): Promise<{ shares: SplitShare[]; unpaid: number[] }> {
  const owed = new Map<number, number>();
  for (const l of lines) owed.set(l.artist_id, (owed.get(l.artist_id) ?? 0) + l.cents);
  const fees = new Map(delivery.map((d) => [d.artist_id, d.price * 100]));

  const { data: accounts } = await db.from("artist_bank_accounts")
    .select("id, artist_id, bank, bank_code, account_number, account_holder, paystack_subaccount")
    .in("artist_id", [...owed.keys()]).eq("env", env);
  const { data: artists } = await db.from("artists").select("id, name").in("id", [...owed.keys()]);
  const names = new Map((artists ?? []).map((a: { id: number; name: string }) => [a.id, a.name]));

  const shares: SplitShare[] = [];
  for (const acct of accounts ?? []) {
    const sub = await ensureSubaccount(db, env, acct, names.get(acct.artist_id) ?? acct.account_holder);
    if (!sub.code) continue;
    shares.push({
      subaccount: sub.code, artist_id: acct.artist_id,
      share: Math.floor(owed.get(acct.artist_id)! * (1 - COMMISSION)) + (fees.get(acct.artist_id) ?? 0),
    });
  }
  const paid = new Set(shares.map((s) => s.artist_id));
  return { shares, unpaid: [...owed.keys()].filter((id) => !paid.has(id)) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json(req, 405, { error: "method" });

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json(req, 400, { error: "json" }); }

  // checkout asks first: until this env takes card payment it says purchases open soon
  if (body.action === "status") return json(req, 200, { payable: secretKey(resolveEnv(req, body.env)) !== "" });

  if (text(body.website, 200)) return json(req, 200, { ok: true });   // honeypot

  if (!validToken(body.token)) return json(req, 400, { error: "token" });
  const f = {
    name: text(body.name, 200),
    email: text(body.email, 320),
    address: text(body.address, 500),
    city: text(body.city, 200),
    country: text(body.country, 200),
  };
  if (!f.name || !EMAIL.test(f.email)) return json(req, 400, { error: "fields" });

  const lines = orderLines(body);
  if (!lines) return json(req, 400, { error: "works" });
  const ids = [...new Set(lines.map((l) => l.work_id))];

  const db = admin();
  const ipHash = await hashIp(clientIp(req));
  const wait = await rateLimited(db, [`order:${ipHash}`, `order:sess:${body.token}`], 5, 3600);
  if (wait) return json(req, 429, { error: "rate" }, { "Retry-After": String(wait) });

  const env = resolveEnv(req, body.env);
  if (!secretKey(env)) return json(req, 503, { error: "not_live" });

  // where Paystack sends the buyer back: this site, on the caller's own origin
  let returnUrl: URL;
  try { returnUrl = new URL(text(body.return_url, 500)); } catch { return json(req, 400, { error: "return_url" }); }
  const origin = req.headers.get("origin") ?? "";
  if (returnUrl.origin !== origin || !allowedOrigin(origin)) return json(req, 400, { error: "return_url" });
  returnUrl.search = "";
  returnUrl.hash = "";
  const { data: works, error: worksError } = await db.from("works")
    .select("id, artist_id, title, price, available, sell_original, sell_prints, print_price, prints_available")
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

  const artistIds = [...new Set(works!.map((w) => w.artist_id as number))];
  const { data: artists, error: artistsError } = await db.from("artists")
    .select("id, name, based, courier, courier_price, pickup, pickup_price").in("id", artistIds).eq("env", env);
  if (artistsError || artists!.length !== artistIds.length) return json(req, 500, { error: "store" });
  const delivery = deliveries(artists as Artist[], body.delivery);
  if (!delivery) return json(req, 400, { error: "delivery" });
  // the address is for the courier: an order only collected has none
  const shipped = delivery.some((d) => d.method === "courier");
  if (shipped && (!f.address || !f.city || !f.country)) return json(req, 400, { error: "fields" });
  if (!shipped) Object.assign(f, { address: "", city: "", country: "" });
  const deliveryTotal = delivery.reduce((sum, d) => sum + d.price, 0);

  const items = lines.map((l) => {
    const w = byId.get(l.work_id)!;
    return { work_id: w.id, title: w.title, kind: l.kind, quantity: l.qty,
             price: l.kind === "print" ? w.print_price : w.price };
  });

  const { shares, unpaid } = await artistShares(db, env, items.map((i) => ({
    artist_id: byId.get(i.work_id)!.artist_id as number, cents: i.price * i.quantity * 100,
  })), delivery);
  if (unpaid.length) {
    const waiting = items.filter((i) => unpaid.includes(byId.get(i.work_id)!.artist_id as number)).map((i) => i.work_id);
    return json(req, 409, { error: "no_payout", work_ids: [...new Set(waiting)] });
  }

  const sessionId = await resolveSession(db, req, body.token, env, ipHash);
  const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0) + deliveryTotal;
  const reference = `saam-${env}-${crypto.randomUUID()}`;

  const { data: order, error } = await db.from("orders")
    .insert({
      env, session_id: sessionId, ...f, total, delivery, delivery_total: deliveryTotal,
      status: "pending", reference, split: shares,
      // the terms the buyer accepted at checkout (null: a page from before the checkbox)
      terms_version: text(body.terms_version, 20) || null,
    })
    .select("id").single();
  if (error) return json(req, 500, { error: "store" });

  const { error: itemsError } = await db.from("order_items").insert(
    items.map((i) => ({ order_id: order.id, ...i })),
  );
  if (itemsError) {
    await db.from("orders").delete().eq("id", order.id);
    return json(req, 500, { error: "store" });
  }

  const pay = await initialize(env, {
    email: f.email, amountCents: total * 100, reference, callbackUrl: returnUrl.href, orderId: order.id,
    split: buildSplit(shares),
  });
  if (!pay.ok || typeof pay.data.authorization_url !== "string") {
    await db.from("orders").delete().eq("id", order.id);
    return json(req, 502, { error: "payment" });
  }
  return json(req, 200, {
    ok: true, order_id: order.id, total, delivery_total: deliveryTotal, reference, authorization_url: pay.data.authorization_url,
  });
});
