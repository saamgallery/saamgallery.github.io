// studio — an artist's own record and works.
//
// Who the caller is acting as comes from _shared/artist.ts: their own
// artist row when signed in, or — on staging only — the artist the
// request names. Only that artist's rows are ever changed.
//
// Every action answers with the rows as stored, so the browser can
// update its cache from the source of truth. Photographs are handled
// by the `work-image` function.
//
// Actions: me, update_artist, create_work, update_work, delete_work, and
// bank / update_bank — the artist's payout account, answered masked;
// saving it also creates the artist's Paystack subaccount (split
// payments), where this env has a key — and banks, Paystack's list.
// terms answers the latest version of the artist terms the artist
// accepted; accept_terms records accepting the current one. Until they
// have, every change answers 403 { error: "terms" }.

import { admin, clientIp, cors, hashIp, json, text } from "../_shared/common.ts";
import {
  acceptedTerms, ARTIST_COLS, ARTIST_TERMS_VERSION, BUCKET, MAX_DELIVERY, MIN_PRICE, nextReview, ownWork,
  resolveArtist, WORK_COLS,
} from "../_shared/artist.ts";
import { notifyGallery } from "../_shared/notify.ts";
import { deactivateSubaccount, ensureSubaccount, listBanks } from "../_shared/paystack.ts";

// An artist's details. Delivery options come with them: courier, self
// pickup or both, each priced in rands (0 is free). A page from before
// delivery options sends none, and leaves them as they are.
function artistFields(v: Record<string, unknown>) {
  let instagram = text(v.instagram, 100);
  if (instagram && !instagram.startsWith("@")) instagram = "@" + instagram;
  const row: Record<string, unknown> = {
    name: text(v.name, 200), medium: text(v.medium, 200), based: text(v.based, 200),
    instagram, short: text(v.short, 300), bio: text(v.bio, 5000),
  };
  if (v.courier !== undefined || v.pickup !== undefined) {
    row.courier = v.courier === true;
    row.courier_price = whole(v.courier_price, MAX_DELIVERY);
    row.pickup = v.pickup === true;
    row.pickup_price = whole(v.pickup_price, MAX_DELIVERY);
    if (!row.courier && !row.pickup) return null;     // at least one way to get the work
  }
  return row.name ? row : null;
}

function whole(value: unknown, most: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.min(most, Math.round(n))) : 0;
}

// A work's fields. The original is offered when sell_original is true —
// or missing, from a page that predates prints, whose works all sell
// their original (their print fields are then left as they are).
function workFields(v: Record<string, unknown>) {
  const legacy = v.sell_original === undefined;
  const row: Record<string, unknown> = {
    title: text(v.title, 300), year: text(v.year, 20), medium: text(v.medium, 200),
    size: text(v.size, 100),
    price: whole(v.price, 2_000_000_000),
    available: v.available === true,
    nudity: v.nudity === true,
    sell_original: legacy || v.sell_original === true,
  };
  if (!legacy) {
    row.sell_prints = v.sell_prints === true;
    row.print_price = whole(v.print_price, 2_000_000_000);
    row.prints_available = whole(v.prints_available, 1_000_000);
  }
  if (!row.title) return null;
  if (row.sell_original && (row.price as number) < MIN_PRICE) return null;
  if (row.sell_prints && (row.print_price as number) < MIN_PRICE) return null;
  return row;
}

const ACCOUNT_TYPES = ["cheque", "savings", "business"];

// The actions that change something: refused until the artist has
// accepted the current artist terms.
const CHANGES = ["update_artist", "create_work", "update_work", "delete_work", "update_bank"];

// Bank details as sent; the account number keeps only its digits.
function bankFields(v: Record<string, unknown>) {
  const row = {
    account_holder: text(v.account_holder, 200),
    bank: text(v.bank, 100),
    bank_code: text(v.bank_code, 20) || null,
    account_number: text(v.account_number, 40).replace(/[\s-]/g, ""),
    account_type: text(v.account_type, 20),
  };
  const ok = row.account_holder && row.bank && /^[0-9]{6,16}$/.test(row.account_number) &&
    ACCOUNT_TYPES.includes(row.account_type);
  return ok ? row : null;
}

const BANK_COLS = "id, account_holder, bank, bank_code, account_number, account_type, " +
  "paystack_subaccount, paystack_verified, paystack_account_name";

// What the studio may see of an account: never the whole number, nor the
// subaccount code — only whether payouts are connected.
// deno-lint-ignore no-explicit-any
function maskBank(row: any, message?: string) {
  return row && {
    account_holder: row.account_holder, bank: row.bank, bank_code: row.bank_code,
    account_type: row.account_type, account_last4: row.account_number.slice(-4),
    connected: !!row.paystack_subaccount,
    verified: row.paystack_verified, paystack_name: row.paystack_account_name,
    ...(message ? { message } : {}),
  };
}

// Every save of payout details is recorded and the gallery is emailed:
// a stolen login could otherwise redirect an artist's payouts unseen.
async function recordChange(
  // deno-lint-ignore no-explicit-any
  db: any, req: Request, env: number, me: Record<string, unknown>, signedIn: boolean,
  // deno-lint-ignore no-explicit-any
  before: any, after: any, connected: boolean, message?: string,
) {
  const last4 = (n: string | null | undefined) => n ? n.slice(-4) : null;
  const ipHash = await hashIp(clientIp(req));
  const was = before ? `${before.bank}, account ending ${last4(before.account_number)}` : "none";
  const now = `${after.bank}, account ending ${last4(after.account_number)} (${after.account_type}), ` +
    `holder ${after.account_holder}`;
  const notified = await notifyGallery(env,
    `Payout account ${before ? "changed" : "added"}: ${me.name}`,
    [
      `${me.name} (artist ${me.id}) ${before ? "changed" : "added"} their payout bank account.`,
      "",
      `Before: ${was}`,
      `Now:    ${now}`,
      `Paystack: ${connected ? "connected" : "not connected" + (message ? ` (${message})` : "")}` +
        (after.paystack_account_name ? `, name on the account: ${after.paystack_account_name}` : ""),
      `Saved: ${new Date().toISOString()}, ${signedIn ? "signed in" : "staging, no login"}`,
      "",
      "If the artist didn't make this change, deactivate their subaccount in the Paystack dashboard " +
        "(Subaccounts) and contact them before their next sale settles.",
    ].join("\n"));
  await db.from("bank_account_changes").insert({
    env, artist_id: me.id, old_bank: before?.bank ?? null, old_last4: last4(before?.account_number),
    new_bank: after.bank, new_last4: last4(after.account_number), account_holder: after.account_holder,
    signed_in: signedIn, ip_hash: ipHash, connected, notified,
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json(req, 405, { error: "method" });

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json(req, 400, { error: "json" }); }

  const db = admin();
  const who = await resolveArtist(req, db, body.env, body.artist_id);
  if (who instanceof Response) return who;
  const { me, env, signedIn, userId } = who;
  const now = new Date().toISOString();

  if (CHANGES.includes(String(body.action)) && await acceptedTerms(db, me) !== ARTIST_TERMS_VERSION) {
    return json(req, 403, { error: "terms" });
  }

  switch (body.action) {
    case "me":
      return json(req, 200, { artist: me });

    case "terms":
      return json(req, 200, { version: await acceptedTerms(db, me), current: ARTIST_TERMS_VERSION });

    case "accept_terms": {
      // a page from before the terms changed is asked to reload, not counted
      if (body.version !== ARTIST_TERMS_VERSION) return json(req, 409, { error: "terms_version" });
      const { error } = await db.from("artist_terms_acceptances").upsert({
        env, artist_id: me.id, version: ARTIST_TERMS_VERSION, accepted_at: now,
        user_id: userId, ip_hash: await hashIp(clientIp(req)),
      }, { onConflict: "artist_id,version", ignoreDuplicates: true });
      if (error) return json(req, 500, { error: "store" });
      return json(req, 200, { version: ARTIST_TERMS_VERSION });
    }

    case "update_artist": {
      const row = artistFields((body.artist ?? {}) as Record<string, unknown>);
      if (!row) return json(req, 400, { error: "fields" });
      const { data, error } = await db.from("artists").update({ ...row, updated_at: now })
        .eq("id", me.id).select(ARTIST_COLS).single();
      if (error) return json(req, 500, { error: "store" });
      return json(req, 200, { artist: data });
    }

    case "create_work": {
      const row = workFields((body.work ?? {}) as Record<string, unknown>);
      if (!row) return json(req, 400, { error: "fields" });
      const review = nextReview(row.nudity as boolean, null);
      const { data, error } = await db.from("works").insert({ ...row, review, env, artist_id: me.id })
        .select(WORK_COLS).single();
      if (error) return json(req, 500, { error: "store" });
      return json(req, 200, { work: data });
    }

    case "update_work": {
      const row = workFields((body.work ?? {}) as Record<string, unknown>);
      if (!row) return json(req, 400, { error: "fields" });
      const work = await ownWork(db, me, body.id);
      if (!work) return json(req, 404, { error: "work" });
      const review = nextReview(row.nudity as boolean, work.review);
      const { data, error } = await db.from("works").update({ ...row, review, updated_at: now })
        .eq("id", body.id).select(WORK_COLS).single();
      if (error) return json(req, 500, { error: "store" });
      return json(req, 200, { work: data });
    }

    case "delete_work": {
      const work = await ownWork(db, me, body.id);
      if (!work) return json(req, 404, { error: "work" });
      const { error } = await db.from("works").delete().eq("id", work.id);
      if (error) return json(req, 500, { error: "store" });
      if (work.image) await db.storage.from(BUCKET).remove([work.image]);
      return json(req, 200, { ok: true });
    }

    case "banks":
      return json(req, 200, { banks: await listBanks(env) });

    case "bank": {
      const { data, error } = await db.from("artist_bank_accounts")
        .select(BANK_COLS).eq("artist_id", me.id).maybeSingle();
      if (error) return json(req, 500, { error: "store" });
      if (!data || data.paystack_subaccount) return json(req, 200, { bank: maskBank(data) });
      // saved before payouts could connect (or Paystack was down): try again
      const sub = await ensureSubaccount(db, env, data, String(me.name ?? data.account_holder));
      const { data: saved } = await db.from("artist_bank_accounts").select(BANK_COLS).eq("id", data.id).single();
      return json(req, 200, { bank: maskBank(saved ?? data, sub.code ? undefined : sub.message) });
    }

    case "update_bank": {
      const row = bankFields((body.bank ?? {}) as Record<string, unknown>);
      if (!row) return json(req, 400, { error: "fields" });
      const { data: before } = await db.from("artist_bank_accounts")
        .select("bank, account_number, paystack_subaccount").eq("artist_id", me.id).maybeSingle();
      // a changed account gets a fresh Paystack subaccount
      const { data, error } = await db.from("artist_bank_accounts")
        .upsert({
          ...row, env, artist_id: me.id, updated_at: now,
          paystack_subaccount: null, paystack_verified: null, paystack_account_name: null,
        }, { onConflict: "artist_id" })
        .select(BANK_COLS).single();
      if (error) return json(req, 500, { error: "store" });
      if (before?.paystack_subaccount) await deactivateSubaccount(env, before.paystack_subaccount);

      const sub = await ensureSubaccount(db, env, data, String(me.name ?? row.account_holder));
      const { data: saved } = await db.from("artist_bank_accounts").select(BANK_COLS).eq("id", data.id).single();
      await recordChange(db, req, env, me, signedIn, before, saved ?? data, !!sub.code, sub.message);
      return json(req, 200, { bank: maskBank(saved ?? data, sub.code ? undefined : sub.message) });
    }

    default:
      return json(req, 400, { error: "action" });
  }
});
