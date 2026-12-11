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
//
// `{ action: "status" }` answers only { payable }: whether this env takes
// card payment yet.
//
// Split payments: each artist on the order with a payout account gets
// their lines' total less SAAM's commission, settled by Paystack straight
// to their subaccount (made here if the account predates it). The split
// sent is stored on the order.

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

// Each artist's share of the order, for those with a Paystack subaccount.
// deno-lint-ignore no-explicit-any
async function artistShares(db: any, env: number, lines: { artist_id: number; cents: number }[]): Promise<SplitShare[]> {
  const owed = new Map<number, number>();
  for (const l of lines) owed.set(l.artist_id, (owed.get(l.artist_id) ?? 0) + l.cents);

  const { data: accounts } = await db.from("artist_bank_accounts")
    .select("id, artist_id, bank, bank_code, account_number, account_holder, paystack_subaccount")
    .in("artist_id", [...owed.keys()]).eq("env", env);
  const { data: artists } = await db.from("artists").select("id, name").in("id", [...owed.keys()]);
  const names = new Map((artists ?? []).map((a: { id: number; name: string }) => [a.id, a.name]));

  const shares: SplitShare[] = [];
  for (const acct of accounts ?? []) {
    const sub = await ensureSubaccount(db, env, acct, names.get(acct.artist_id) ?? acct.account_holder);
    if (!sub.code) continue;   // paid out by hand instead
    shares.push({
      subaccount: sub.code, artist_id: acct.artist_id,
      share: Math.floor(owed.get(acct.artist_id)! * (1 - COMMISSION)),
    });
  }
  return shares;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json(req, 405, { error: "method" });

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json(req, 400, { error: "json" }); }

  // checkout asks first, to say whether the buyer pays by card or is invoiced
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

  const shares = await artistShares(db, env, items.map((i) => ({
    artist_id: byId.get(i.work_id)!.artist_id as number, cents: i.price * i.quantity * 100,
  })));
  if (shares.length) await db.from("orders").update({ split: shares }).eq("id", order.id);

  const tx = { email: f.email, amountCents: total * 100, reference, callbackUrl: returnUrl.href, orderId: order.id };
  let pay = await initialize(env, { ...tx, split: buildSplit(shares) });
  if (!pay.ok && shares.length) {
    // a refused split mustn't stop the sale: take it unsplit, pay out by hand
    pay = await initialize(env, tx);
    if (pay.ok) await db.from("orders").update({ split: null }).eq("id", order.id);
  }
  if (!pay.ok || typeof pay.data.authorization_url !== "string") {
    await db.from("orders").delete().eq("id", order.id);
    return json(req, 502, { error: "payment" });
  }
  return json(req, 200, {
    ok: true, order_id: order.id, total, reference, authorization_url: pay.data.authorization_url,
  });
});
