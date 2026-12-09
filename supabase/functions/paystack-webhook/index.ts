// paystack-webhook — Paystack's server-to-server notice of a payment.
// Set as the webhook URL on both the Test and the Live side of the
// Paystack dashboard. The signature says which key (so which env) sent
// it; only charge.success is acted on, and settling is idempotent, so
// Paystack's retries and the buyer's own return (`payment`) can't
// double-count. Always answers 200 to a genuine notice so Paystack
// stops retrying; 401 to anything unsigned.

import { admin } from "../_shared/common.ts";
import { settle, signedBy } from "../_shared/paystack.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method", { status: 405 });

  const raw = await req.text();
  const env = await signedBy(raw, req.headers.get("x-paystack-signature") ?? "");
  if (env === null) return new Response("signature", { status: 401 });

  let event: { event?: string; data?: Record<string, unknown> };
  try { event = JSON.parse(raw); } catch { return new Response("json", { status: 400 }); }
  if (event.event !== "charge.success" || !event.data) return new Response("ok");

  const db = admin();
  // the order must belong to the env whose key signed the notice
  const { data: order } = await db.from("orders").select("env")
    .eq("reference", String(event.data.reference ?? "")).maybeSingle();
  if (!order || order.env !== env) return new Response("ok");

  try {
    await settle(db, event.data);
  } catch {
    return new Response("store", { status: 500 });   // Paystack will retry
  }
  return new Response("ok");
});
