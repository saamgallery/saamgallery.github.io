// ============================================================
//  Paystack, shared by `order`, `payment` and `paystack-webhook`.
//  Staging (env 0) uses the TEST secret key and production (env 1)
//  the LIVE one, so a staging checkout can never take real money.
// ============================================================

import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

const API = "https://api.paystack.co";

// The secret key for an env, or "" when it is missing or is the wrong
// kind (a live key configured for staging is refused, not used).
export function secretKey(env: number): string {
  const key = Deno.env.get(env === 1 ? "PAYSTACK_SECRET_KEY_LIVE" : "PAYSTACK_SECRET_KEY_TEST") ?? "";
  return key.startsWith(env === 1 ? "sk_live_" : "sk_test_") ? key : "";
}

type Reply = { ok: boolean; data: Record<string, unknown> };

async function call(env: number, method: string, path: string, body?: unknown): Promise<Reply> {
  const key = secretKey(env);
  if (!key) return { ok: false, data: { message: "no key" } };
  try {
    const res = await fetch(API + path, {
      method,
      headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
    const out = await res.json().catch(() => ({}));
    return { ok: res.ok && out.status === true, data: (out.data ?? {}) as Record<string, unknown> };
  } catch {
    return { ok: false, data: {} };
  }
}

// Start a transaction; the buyer pays on Paystack's page at
// data.authorization_url and comes back to callbackUrl?reference=…
export function initialize(env: number, t: {
  email: string; amountCents: number; reference: string; callbackUrl: string; orderId: number;
}): Promise<Reply> {
  return call(env, "POST", "/transaction/initialize", {
    email: t.email,
    amount: t.amountCents,
    currency: "ZAR",
    reference: t.reference,
    callback_url: t.callbackUrl,
    metadata: {
      order_id: t.orderId,
      env,
      // Paystack's Cancel returns here too, so the page can say so
      cancel_action: t.callbackUrl + (t.callbackUrl.includes("?") ? "&" : "?") + "reference=" + encodeURIComponent(t.reference),
    },
  });
}

export function verify(env: number, reference: string): Promise<Reply> {
  return call(env, "GET", "/transaction/verify/" + encodeURIComponent(reference));
}

// A transaction Paystack says succeeded → settle the order. Returns the
// order's status (paid / oversold / mismatch / …), or null when the
// reference isn't one of ours or the charge didn't succeed.
export async function settle(db: SupabaseClient, tx: Record<string, unknown>): Promise<string | null> {
  if (tx.status !== "success" || typeof tx.reference !== "string") return null;
  const { data, error } = await db.rpc("mark_order_paid", {
    p_reference: tx.reference,
    p_amount: Number(tx.amount),
    p_currency: String(tx.currency ?? ""),
    p_paystack_id: typeof tx.id === "number" ? tx.id : null,
    p_fees: typeof tx.fees === "number" ? tx.fees : null,
    p_channel: typeof tx.channel === "string" ? tx.channel : null,
    p_paid_at: typeof tx.paid_at === "string" ? tx.paid_at : null,
  });
  if (error) throw error;
  return data as string | null;
}

// The env whose secret key signed this webhook body, or null.
// Paystack signs with HMAC-SHA512 of the raw body, hex, in
// x-paystack-signature.
export async function signedBy(raw: string, signature: string): Promise<number | null> {
  for (const env of [1, 0]) {
    const key = secretKey(env);
    if (!key) continue;
    const k = await crypto.subtle.importKey(
      "raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-512" }, false, ["sign"],
    );
    const mac = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(raw)));
    const hex = Array.from(mac).map((b) => b.toString(16).padStart(2, "0")).join("");
    if (sameText(hex, signature.toLowerCase())) return env;
  }
  return null;
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
