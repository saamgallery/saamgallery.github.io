# SAAM — Supabase back end

Project **`saamgallery`** (`dfetvuridflamauzmqoa`, eu-west-2 London), in the
`aleroux85` organisation. The online build (`make stg`) talks to it; `make dev`
strips every call to it.

- **Database** — the schema is `db/NNN_*.sql`, applied in order.
- **Auth** — email + password, for artists only. There is no sign-up: the
  gallery creates each account and links it to an artist row.
- **Edge functions** — `supabase/functions/<name>/index.ts`, with shared code in
  `supabase/functions/_shared/common.ts` (and `_shared/paystack.ts`). All eight
  run with `verify_jwt = false` (see `config.toml`): the browser calls them with
  only the publishable key, and Paystack calls the webhook with none. Each does
  its own checking.

| function | does | limit |
| --- | --- | --- |
| `track-visit` | one `page_views` row per load; bots dropped | 60/min per IP |
| `enquiry` | stores an enquiry about a work or a studio | 5 per 10 min per IP and per session |
| `apply` | stores an artist's application to join, on a package (`free` / `unlimited`) | 3/hour per IP and per session |
| `order` | prices the held works from the catalogue, stores the order `pending`, and starts a Paystack transaction (answers its `authorization_url`) | 5/hour per IP and per session |
| `payment` | the buyer is back from Paystack: verifies the reference with Paystack, settles the order if paid, answers `paid` / `oversold` / `mismatch` / `processing` / `unpaid` | 30 per 10 min per IP |
| `paystack-webhook` | Paystack's `charge.success` notice: checks the signature (HMAC-SHA512 with the secret key), settles the order | — (signed) |
| `studio` | the artist's own `artists` row, `works` and payout account (`me`, `update_artist`, `create_work`, `update_work`, `delete_work`, `bank`, `update_bank`, `banks`); saving an account creates the artist's Paystack subaccount | 120/min per user (staging: per IP) |
| `work-image` | a work's photograph (multipart): decode, refuse 300px wide or less (422), resize to 300px wide, JPEG q82, store in `artworks`; or `remove=1` | shares `studio`'s limit |

`studio` and `work-image` decide who the caller is acting as in
`_shared/artist.ts`. `studio` reads the caller's access token, finds the artist whose `user_id`
matches in the caller's env, and only ever touches that artist's rows. A
request **without** a login is allowed for staging only: it names the artist
(`artist_id`), and only an env `0` row is accepted. Production rows always need
the artist's own login (401 otherwise).

## Setting it up from scratch

1. **Schema.** Run `db/001_shared.sql` … `db/005_seed_catalogue.sql` in order
   (SQL editor, or `supabase db` / the MCP `apply_migration`). `005` seeds the
   roster from `ui/demo.js` into staging (env 0, same ids as dev) and copies it
   to production (env 1, new ids); run it once only. `006` adds `works.image`
   and creates the public `artworks` storage bucket (JPEG only, 2 MB cap).
   Nothing writes to the bucket but `work-image`: `storage.objects` has no
   policies, so the publishable key can read the images but never upload.
   `007` adds `applications`, written by `apply`. `008` adds the nudity review
   to `works` (see below). `009` adds payment status to `orders` and the
   `mark_order_paid()` function (see [Payments](#payments-paystack)). `010`
   adds originals and prints to `works` (`sell_original`, `sell_prints`,
   `print_price`, `prints_available`), `kind` and `quantity` to
   `order_items`, the private `artist_bank_accounts` table, and teaches
   `mark_order_paid()` about prints. `011` adds the Paystack bank code and
   subaccount details to `artist_bank_accounts`, and `split` to `orders`.
2. **Functions.** Deploy each with JWT verification off:

   ```bash
   supabase functions deploy track-visit --no-verify-jwt
   supabase functions deploy enquiry     --no-verify-jwt
   supabase functions deploy order       --no-verify-jwt
   supabase functions deploy studio      --no-verify-jwt
   supabase functions deploy work-image  --no-verify-jwt
   supabase functions deploy apply       --no-verify-jwt
   supabase functions deploy payment     --no-verify-jwt
   supabase functions deploy paystack-webhook --no-verify-jwt
   ```

3. **`IP_HASH_SALT`.** Edge Functions → Secrets → add `IP_HASH_SALT`, a long
   random string (`openssl rand -hex 32`). Keep it the same for every function
   and never change it, or the same visitor hashes differently afterwards.
   Without it, IPs are hashed unsalted.
   Add the two Paystack secret keys too (see [Payments](#payments-paystack)).
4. **Turn off sign-up.** Authentication → Sign In / Providers → untick
   **Allow new users to sign up**. Unlinked accounts can't change anything
   (`studio` answers 403), but nobody should be able to make one.
5. **Artist accounts.** For each artist: Authentication → Users → **Add user →
   Create new user**, with their email, a password, and **Auto Confirm User**
   ticked. Then link the login to the artist row:

   ```sql
   -- links the login to the artist's staging AND production rows
   UPDATE artists SET user_id = (SELECT id FROM auth.users WHERE email = 'artist@example.com')
   WHERE name = 'Thandi Mokoena';
   ```

   Add `AND env = 0` to link staging only (e.g. a test login).

   Send the artist their email and password. To reset one, edit the user in
   the dashboard.
6. **Frontend config.** `SUPABASE_URL` and `SUPABASE_KEY` (the publishable key)
   are at the top of the online block in `ui/layout.js`.

## Listing rules: minimum price and nudity review

The terms (`/terms`, `ui/comps/terms.js`) set two rules the studio enforces,
in the form and again in `studio` (`MIN_PRICE` and `nextReview()` in
`_shared/artist.ts`):

- **Price** — a work is listed at R200 or more; `studio` answers 400 otherwise.
- **Nudity** — an artist ticks *Contains nudity* on a work, which saves it with
  `works.nudity = true` and `review = 'pending'`. Visitors only see works whose
  `review` is `none` or `approved` (the `public read` policy on `works`), so a
  pending work stays off the site. A new photograph of a marked work sets it
  back to `pending` (`work-image`). Unticking the box returns a work to `none`,
  except that a `rejected` work stays rejected.

The panel works in the SQL editor (or Table Editor → `works`):

```sql
SELECT id, env, artist_id, title, image FROM works WHERE review = 'pending';
UPDATE works SET review = 'approved' WHERE id = 123;   -- or 'rejected'
```

The R50 review fee is stated in the terms but not charged by the site yet.

**Photographs** are stored 300 pixels wide, to discourage copying (the terms
say so), so an upload must be more than 300 pixels wide: the studio checks
before saving, and `work-image` answers 422 otherwise (`WIDTH`; `IMAGE_WIDTH`
in `ui/comps/studio.js`).

## Payments (Paystack)

Buyers pay for the works at checkout; prices include delivery, which each artist arranges. The flow is
`order` → Paystack's payment page → back to the site with `?reference=…` →
`payment`. Separately, Paystack calls `paystack-webhook`. Both settle through
`mark_order_paid()` (`db/009_payments.sql`, updated in `010`). It runs once
per order: it checks the amount (in cents) and the currency (`ZAR`), then marks the
order `paid` (originals sold, prints taken off `prints_available`), or
`oversold` / `mismatch`.

**Setup**, in the Paystack dashboard (Settings → API Keys & Webhooks):

1. **Secret keys → Supabase.** Edge Functions → Secrets:
   - `PAYSTACK_SECRET_KEY_TEST` — the `sk_test_…` key, used for staging (env 0)
   - `PAYSTACK_SECRET_KEY_LIVE` — the `sk_live_…` key, used for production (env 1)

   A key of the wrong kind is ignored (a live key set as the test key is never
   used), so staging can't take real money. An env **without** its key takes no
   orders at all: checkout asks `order` (`{ action: "status" }`) and shows
   "Purchases open soon" instead of the form, and `order` answers 503
   `not_live` to anything else. That is how production runs until the live
   account is approved. Adding the key switches payment on at once; nothing needs redeploying.
   If Paystack itself fails while a key is set, `order` answers 502 and the
   buyer is told nothing was charged.
2. **Webhook URL** — set the *same* URL on both the Test and the Live side:
   `https://dfetvuridflamauzmqoa.supabase.co/functions/v1/paystack-webhook`.
   The function tells test from live by which key signed the notice, and only
   settles an order of the matching env.
3. **Callback URL** — leave the dashboard's blank: `order` sends one per
   transaction (the site the buyer came from).
4. **Live mode** needs the Paystack business to be activated (KYC, settlement
   bank account). The whole payment settles to that account; artist payouts
   are made by the gallery for now.

**Test it on staging** with Paystack's test cards (e.g. `4084 0840 8408 4081`,
any future expiry, CVV `408`), then look:

```sql
SELECT id, created_at, status, total, paid_cents, fees_cents, channel, reference
  FROM orders WHERE env = 0 ORDER BY id DESC LIMIT 10;
```

**What needs a person:**

- `oversold` — paid, but an original sold, the prints ran out, or a work was
  deleted first. Refund it in the Paystack dashboard (Transactions → the
  reference → Refund) and email the buyer. Nothing on the order was marked
  sold or taken off the print count.
- `mismatch` — Paystack charged an amount other than `total × 100` cents, or not in ZAR.
  Check it in the dashboard.
- `pending` for long — the buyer cancelled or never paid. Nothing to do;
  the works stayed available.

## Artists' bank accounts

Artists enter their payout account in the studio (`bank` / `update_bank` in
`studio`). It lives in `artist_bank_accounts`: RLS on, no policies, no grants
to `anon` or `authenticated`. The function answers only the last four digits.
To read it for a payout:

```sql
SELECT a.name, b.bank, b.account_type, b.account_holder, b.account_number, b.updated_at
  FROM artist_bank_accounts b JOIN artists a ON a.id = b.artist_id
  WHERE b.env = 1 ORDER BY a.name;
```

On staging, as with the rest of the studio, anyone can enter an account for any
staging artist, so treat staging accounts as test data.

### Change notices

Every save is written to `bank_account_changes` (bank and last four digits
before and after, the holder, whether the caller was signed in, a hashed IP,
whether payouts connected) and emailed to the gallery through
[Resend](https://resend.com) (`_shared/notify.ts`). Staging emails are subjected
`[staging]`. To turn the email on:

1. In Resend, verify the domain `saam.gallery` (it gives DNS records to add).
2. Add the Supabase secret `RESEND_API_KEY`. Optional: `NOTIFY_FROM`
   (default `SAAM <notifications@saam.gallery>`) and `GALLERY_EMAIL`
   (default `hello@saam.gallery`).

Without the key nothing is sent, and the row says `notified = false`.

```sql
SELECT c.changed_at, a.name, c.old_bank, c.old_last4, c.new_bank, c.new_last4,
       c.signed_in, c.connected, c.notified
  FROM bank_account_changes c JOIN artists a ON a.id = c.artist_id
  WHERE c.env = 1 ORDER BY c.changed_at DESC;
```

### Split payments

- **Subaccounts.** When an artist saves an account, `studio` creates their
  Paystack subaccount (`POST /subaccount`: the artist's name, the bank code
  from Paystack's list, the account number, `percentage_charge` 10). It's
  created in the env's mode: test on staging, live on production. It keeps
  `subaccount_code`, `is_verified` and `account_name` from the reply. Saving a
  different account makes a new subaccount and deactivates the old one. In an
  env without a key yet, the account is saved unconnected, and it connects the
  next time the artist opens the studio, or at their first sale, once the key is there.
- **The split.** `order` sends `/transaction/initialize` an inline split:
  `type: flat`, `currency: ZAR`, `bearer_type: all-proportional`, and per
  connected artist `{ subaccount, share }`, where `share` is their lines' total in cents
  × 0.9. SAAM's main account keeps the rest. SAAM never receives an artist's share
  to pay on: a work whose artist has no connected subaccount can't be bought
  (`order` answers 409 `no_payout`), and if Paystack refuses the split the
  order fails (502) rather than going through unsplit.
- **No ID verification.** Paystack's South African account check
  (`POST /bank/validate`) needs an ID, passport or company registration number,
  which the studio doesn't ask for. What Paystack checks on its own when it makes a
  subaccount shows in `paystack_verified` / `paystack_account_name`.
- **When artists are paid.** Paystack settles a subaccount on its own settlement
  schedule (usually the next working day), and the terms say so: an artist
  whose sale is cancelled or refunded repays their share, or SAAM deducts it
  from later sales.

```sql
SELECT a.name, b.bank, b.paystack_subaccount, b.paystack_verified, b.paystack_account_name
  FROM artist_bank_accounts b JOIN artists a ON a.id = b.artist_id WHERE b.env = 0;
SELECT id, status, total, split FROM orders WHERE split IS NOT NULL ORDER BY id DESC;
```

## Adding an origin

The functions only answer browsers on the origins in `ALLOWED_ORIGINS` in
`_shared/common.ts`: `saam.gallery` (and `www`), `staging.saam.gallery`, the
old github.io Pages origin (kept while the move to the custom domains
settles), and `localhost:5500` / `127.0.0.1:5500` for testing the stg build
with Live Server. `order` only sends Paystack a return address on the caller's own
allowed origin. After changing either list, **redeploy every function**,
since each one bundles its own copy of `common.ts`.

## Staging and production in one database

Every table but `rate_limits` and `order_items` carries `env` (`0` staging, `1`
production), including the catalogue: each environment has its own artists and
works. The functions take env from the origin where it's a custom domain, and
otherwise from the `env` the build sends (`DB_ENV` in `ui/layout.js`, which
`make stg` sets to `0`), and scope every read and write to it.

## Reading the data

Everything except the catalogue is private (RLS on, no policies). Read it in the
dashboard, and filter by build: `WHERE env = 0` is staging, `env = 1` production.

```sql
SELECT created_at, subject, name, email, message FROM enquiries WHERE env = 1 ORDER BY created_at DESC;
SELECT o.created_at, o.status, o.name, o.email, o.total, string_agg(i.title, ', ')
  FROM orders o JOIN order_items i ON i.order_id = o.id
  WHERE o.env = 1 AND o.status IN ('paid', 'oversold', 'mismatch', 'invoiced')
  GROUP BY o.id ORDER BY o.created_at DESC;
```
