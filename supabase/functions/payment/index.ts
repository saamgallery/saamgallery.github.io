// payment — the buyer is back from Paystack: how did it go?
// Asks Paystack about the order's reference (with the key for the
// order's env) and settles the order if the charge succeeded, so the
// page can confirm at once rather than wait for the webhook. Answers
// only the outcome, never the order's details. A paid order emails its
// artists and the buyer (_shared/sale.ts), once.
//
//   { status: "paid" | "oversold" | "mismatch" | "processing" | "unpaid" }

import { admin, clientIp, cors, hashIp, json, rateLimited, text } from "../_shared/common.ts";
import { settle, verify } from "../_shared/paystack.ts";
import { emailSale } from "../_shared/sale.ts";

const STILL_GOING = ["ongoing", "pending", "processing", "queued"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json(req, 405, { error: "method" });

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json(req, 400, { error: "json" }); }
  const reference = text(body.reference, 100);
  if (!/^saam-[01]-[0-9a-f-]{36}$/.test(reference)) return json(req, 400, { error: "reference" });

  const db = admin();
  const ipHash = await hashIp(clientIp(req));
  const wait = await rateLimited(db, [`payment:${ipHash}`], 30, 600);
  if (wait) return json(req, 429, { error: "rate" }, { "Retry-After": String(wait) });

  const { data: order } = await db.from("orders").select("env, status").eq("reference", reference).maybeSingle();
  if (!order) return json(req, 404, { error: "order" });
  if (order.status !== "pending") return json(req, 200, { status: order.status });

  const tx = await verify(order.env, reference);
  if (!tx.ok) return json(req, 502, { error: "paystack" });

  if (tx.data.status === "success") {
    try {
      const status = await settle(db, tx.data);
      if (status === "paid") await emailSale(db, reference).catch((e) => console.error("sale email:", e));
      return json(req, 200, { status });
    } catch {
      return json(req, 500, { error: "store" });
    }
  }
  return json(req, 200, { status: STILL_GOING.includes(String(tx.data.status)) ? "processing" : "unpaid" });
});
