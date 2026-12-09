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

type Reply = { ok: boolean; data: Record<string, unknown>; message?: string };

async function call(env: number, method: string, path: string, body?: unknown): Promise<Reply> {
  return callWith(secretKey(env), method, path, body);
}

async function callWith(key: string, method: string, path: string, body?: unknown): Promise<Reply> {
  if (!key) return { ok: false, data: { message: "no key" } };
  try {
    const res = await fetch(API + path, {
      method,
      headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
    const out = await res.json().catch(() => ({}));
    return {
      ok: res.ok && out.status === true,
      data: (out.data ?? {}) as Record<string, unknown>,
      message: typeof out.message === "string" ? out.message : undefined,
    };
  } catch {
    return { ok: false, data: {} };
  }
}

// Start a transaction; the buyer pays on Paystack's page at
// data.authorization_url and comes back to callbackUrl?reference=…
export function initialize(env: number, t: {
  email: string; amountCents: number; reference: string; callbackUrl: string; orderId: number;
  split?: Record<string, unknown>;
}): Promise<Reply> {
  return call(env, "POST", "/transaction/initialize", {
    ...(t.split ? { split: t.split } : {}),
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

// The commission SAAM keeps on every sale (see the terms); the rest of
// each artist's lines goes to their subaccount.
export const COMMISSION = 0.10;

export type SplitShare = { subaccount: string; artist_id: number; share: number };

// The split for an order: each artist with a subaccount gets their lines'
// total, in cents, less the commission. Paystack's fee is borne by every
// party in proportion to what they receive. Artists without a subaccount
// aren't in it: their share settles to SAAM, to pay out by hand.
export function buildSplit(shares: SplitShare[]) {
  if (!shares.length) return undefined;
  return {
    type: "flat",
    currency: "ZAR",
    bearer_type: "all-proportional",
    subaccounts: shares.map((s) => ({ subaccount: s.subaccount, share: s.share })),
  };
}

// Paystack's South African banks, [{ name, code }] by name. The list is the
// same in test and live mode, so either key will do.
export async function listBanks(env: number): Promise<{ name: string; code: string }[] | null> {
  const key = secretKey(env) || secretKey(env === 1 ? 0 : 1);
  if (!key) return null;
  const res = await callWith(key, "GET", "/bank?country=south%20africa&currency=ZAR&perPage=100");
  if (!res.ok || !Array.isArray(res.data)) return null;
  return (res.data as Record<string, unknown>[])
    .filter((b) => b.active !== false && typeof b.name === "string" && typeof b.code === "string")
    .map((b) => ({ name: b.name as string, code: b.code as string }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

type BankRow = {
  id: number; bank: string; bank_code: string | null; account_number: string;
  account_holder: string; paystack_subaccount: string | null;
};

// A bank's Paystack code from its name, for accounts saved without one
// (from a page that predates Paystack's list): an exact match, ignoring
// case and a trailing "Bank".
async function bankCode(env: number, name: string): Promise<string | null> {
  const plain = (s: string) => s.toLowerCase().replace(/\s+bank$/, "").replace(/\s+/g, " ").trim();
  const banks = await listBanks(env);
  return banks?.find((b) => plain(b.name) === plain(name))?.code ?? null;
}

// The artist's subaccount code, creating it on Paystack (in this env's
// mode) when there is none yet. Null when it can't be made: no bank code,
// no key for this env, or Paystack refused — `message` says why.
export async function ensureSubaccount(
  db: SupabaseClient, env: number, row: BankRow, artistName: string,
): Promise<{ code: string | null; message?: string }> {
  if (row.paystack_subaccount) return { code: row.paystack_subaccount };
  if (!secretKey(env)) return { code: null, message: "payments not live" };
  if (!row.bank_code) {
    row.bank_code = await bankCode(env, row.bank ?? "");
    if (!row.bank_code) return { code: null, message: "no bank code" };
    await db.from("artist_bank_accounts").update({ bank_code: row.bank_code }).eq("id", row.id);
  }

  const res = await call(env, "POST", "/subaccount", {
    business_name: artistName,
    settlement_bank: row.bank_code,
    account_number: row.account_number,
    percentage_charge: COMMISSION * 100,
    description: `SAAM artist payouts (${row.account_holder})`,
  });
  const code = typeof res.data.subaccount_code === "string" ? res.data.subaccount_code : null;
  if (!res.ok || !code) return { code: null, message: res.message ?? "paystack" };

  await db.from("artist_bank_accounts").update({
    paystack_subaccount: code,
    paystack_verified: typeof res.data.is_verified === "boolean" ? res.data.is_verified : null,
    paystack_account_name: typeof res.data.account_name === "string" ? res.data.account_name : null,
  }).eq("id", row.id);
  return { code };
}

// A replaced account's old subaccount stops receiving splits.
export async function deactivateSubaccount(env: number, code: string): Promise<void> {
  await call(env, "PUT", "/subaccount/" + encodeURIComponent(code), { active: false });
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
