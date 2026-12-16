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
| `enquiry` | stores an enquiry about a work or a studio, and emails it to the artist's login email (reply-to: the collector); to the gallery if the artist has no login | 5 per 10 min per IP and per session |
| `apply` | stores an artist's application to join, on a package (`free` / `unlimited`) | 3/hour per IP and per session |
| `order` | prices the held works from the catalogue, stores the order `pending` (with the `terms_version` the buyer accepted), and starts a Paystack transaction (answers its `authorization_url`) | 5/hour per IP and per session |
| `payment` | the buyer is back from Paystack: verifies the reference with Paystack, settles the order if paid, answers `paid` / `oversold` / `mismatch` / `processing` / `unpaid` | 30 per 10 min per IP |
| `paystack-webhook` | Paystack's `charge.success` notice: checks the signature (HMAC-SHA512 with the secret key), settles the order | — (signed) |
| `studio` | the artist's own `artists` row, `works` and payout account (`me`, `update_artist`, `create_work`, `update_work`, `delete_work`, `bank`, `update_bank`, `banks`), and their acceptance of the artist terms (`terms`, `accept_terms`); saving an account creates the artist's Paystack subaccount; changes are refused (403 `terms`) until the current artist terms are accepted | 120/min per user (staging: per IP) |
| `work-image` | a work's photograph (multipart): decode, refuse 400px wide or less (422), resize to 400px wide, JPEG q82, store in `artworks`; or `remove=1` | shares `studio`'s limit |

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
   `012` adds `bank_account_changes`. `013` adds the approval to
   `applications` (`status`, `decided_at`, `decided_by`, `artist_id`), the
   `gallery_admins` table and `auth_user_id()` (see
   [Artists joining](#artists-joining-apply-approve-invite)). `014` lets the
   gallery invite an artist without an application (`invited`). `015` adds
   delivery options to `artists` (`courier`, `courier_price`, `pickup`,
   `pickup_price`, public) and `delivery` / `delivery_total` to `orders`. `016`
   adds `orders.artists_notified_at`, for the sale emails. `017` adds
   `artist_terms_acceptances` (see [Artist terms](#artist-terms)). `018` adds
   `orders.terms_version`: the version of the terms and conditions the buyer
   accepted at checkout (`TERMS_VERSION` in `ui/comps/terms.js`).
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
   supabase functions deploy admin       --no-verify-jwt
   ```

3. **`IP_HASH_SALT`.** Edge Functions → Secrets → add `IP_HASH_SALT`, a long
   random string (`openssl rand -hex 32`). Keep it the same for every function
   and never change it, or the same visitor hashes differently afterwards.
   Without it, IPs are hashed unsalted.
   Add the two Paystack secret keys too (see [Payments](#payments-paystack)).
4. **Turn off sign-up.** Authentication → Sign In / Providers → untick
   **Allow new users to sign up**. Unlinked accounts can't change anything
   (`studio` answers 403), but nobody should be able to make one. Invites
   still work: they're sent by the `admin` function, not by sign-up.
5. **Email and logins.** Set up [Email](#email-google-workspace) and
   [Artists joining](#artists-joining-apply-approve-invite): custom SMTP, the
   redirect URLs, the email templates, and your own admin login.
6. **Frontend config.** `SUPABASE_URL` and `SUPABASE_KEY` (the publishable key)
   are at the top of the online block in `ui/layout.js`.

## Artist terms

Every artist accepts the artist terms (`ui/comps/artist-terms.js`, at
`/artist-terms`): delivery deadlines, delays, damage and returns, and who
repays what when a sale is refunded. They tick a box on the invite's
"choose a password" form; an artist who never did (invited before the
terms existed, or in through "Forgot password?") or who accepted an older
version is shown the terms in the studio and can change nothing until
they accept. `studio` and `work-image` enforce it: every change answers
403 `{ error: "terms" }` without an acceptance of the current version.

Each acceptance is a row in `artist_terms_acceptances` (artist, version,
time, login, hashed IP), the record of what each artist agreed to.

**Changing the terms.** Edit the text, then set `ARTIST_TERMS_VERSION`
(and `ARTIST_TERMS_UPDATED`) in `artist-terms.js` and `ARTIST_TERMS_VERSION`
in `_shared/artist.ts` to the same new date, and deploy `studio` and
`work-image` with the site. Every artist is then asked to accept again.
The terms promise 30 days' notice by email of a material change.

```sql
SELECT a.name, t.version, t.accepted_at
  FROM artists a LEFT JOIN artist_terms_acceptances t ON t.artist_id = a.id
 WHERE a.env = 1 ORDER BY a.name, t.accepted_at DESC;
```

## Email: Google Workspace

Two kinds of email go out from the gallery's Google Workspace mailbox
(`saam.gallery`), both through `smtp.gmail.com`:

- **Login emails** to artists (the invite, "choose a new password") are sent
  by Supabase Auth. Its built-in sender only reaches the project's own team, so
  custom SMTP is required.
- **Notices to the gallery** (a new application, a payout account change)
  are sent by the edge functions (`_shared/notify.ts`, with `nodemailer`).

Setting it up:

1. **An app password.** Sign in to Google as the sending address (say
   `notifications@saam.gallery`, or `hello@`). Turn on 2-Step Verification
   (Google account → Security), then Security → 2-Step Verification →
   **App passwords**: make one called "SAAM". It's 16 letters. If App passwords
   is missing, a Workspace admin must allow 2-Step Verification for the user
   (Admin console → Security → Authentication).
2. **Supabase Auth SMTP.** Authentication → Emails → **SMTP Settings** →
   enable custom SMTP: host `smtp.gmail.com`, port `465`, username the
   sending address, password the app password, sender email the same address
   (or one of its "Send mail as" aliases), sender name `SAAM`. Then raise
   Authentication → Rate Limits → emails per hour from Supabase's low default
   (30 is plenty).
3. **Function secrets.** Edge Functions → Secrets: `SMTP_USER` (the sending
   address) and `SMTP_PASS` (the app password). Optional: `NOTIFY_FROM`
   (default `SAAM <SMTP_USER>`) and `GALLERY_EMAIL`, who is told (default
   `hello@saam.gallery`). Functions use port 465 because Supabase blocks 25
   and 587 for them.

Gmail sends up to 2,000 messages a day from a Workspace mailbox, far more than
the gallery needs.

## Artists joining: apply, approve, invite

Nobody at the gallery chooses, sees or sends an artist's password.

1. **Apply.** An artist sends the form at `/apply`. `apply` stores it in
   `applications` as `pending` and emails the gallery (reply-to: the artist).
2. **Approve or decline** at `/admin` (not linked from the site), signed in
   with an admin login. **Approve** (with a confirm step) calls the `admin`
   function, which:
   - sends Supabase Auth's **invite** email. Its link opens `/studio` on the
     same site, where the artist chooses a password (at least 10 characters).
     If the email already has a login, it sends a "choose a new password" email
     instead and links that login;
   - makes the `artists` row for that login in this env (name, medium, based
     from the application; Instagram if the link was one). The artist fills in
     the rest in the studio;
   - marks the application `approved`, with who and when.

   The new artist is off the public roster until their first work is on the
   wall. **Decline** sends nothing: reply to the artist yourself.
   **Send login link again** re-sends the invite (or a password link) when the
   first expired.

   **Invite an artist** (top of `/admin`) does the same for someone the
   gallery asks itself: name, email, package, and optionally medium and city.
   It's kept as an application with `invited = true`, approved at once, so
   it's listed under Approved and its link can be sent again (`db/014`
   makes `session_id` optional for these rows).
3. **Passwords.** The studio's sign-in has **Forgot password?** (Supabase's
   recovery email, back to `/studio` to choose a new one). A signed-in artist
   can change theirs under **Account** in the studio: it checks the current
   password, then sets the new one.

Staging and production share Supabase Auth, so one login can be an artist on
both; approving on staging makes only a staging (env 0) artist.

### Dashboard settings

- **URL Configuration** (Authentication → URL Configuration): Site URL
  `https://saam.gallery`; Redirect URLs `https://saam.gallery/**` and
  `https://staging.saam.gallery/**` (add `http://localhost:5500/**` to test
  locally). A link to an address not listed falls back to the Site URL, and
  the page then moves itself to `/studio`.
- **Email templates** (Authentication → Emails → Templates): **Invite user**
  and **Reset password**. Keep `{{ .ConfirmationURL }}` as the link. For example,
  invite subject "Your studio at SAAM", body: "You're in. Choose a password for
  your SAAM studio: {{ .ConfirmationURL }}. The link works once."
- **Minimum password length** (Authentication → Sign In / Providers → Email):
  10, matching `MIN_PASSWORD` in `ui/comps/studio.js`.
- **Your admin login.** Authentication → Users → **Add user → Create new user**
  with your email, a strong password and **Auto Confirm User**. Then:

  ```sql
  INSERT INTO gallery_admins (user_id)
  SELECT id FROM auth.users WHERE email = 'you@saam.gallery';
  ```

  An admin login isn't an artist; use a different email for an artist account
  of your own.

Applications and their decisions:

```sql
SELECT id, created_at, name, email, plan, status, decided_at, artist_id
  FROM applications WHERE env = 1 ORDER BY created_at DESC;
```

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

**Photographs** are stored 400 pixels wide, to discourage copying (the terms
say so), so an upload must be more than 400 pixels wide: the studio checks
before saving, and `work-image` answers 422 otherwise (`WIDTH`; `IMAGE_WIDTH`
in `ui/comps/studio.js`).

## Payments (Paystack)

Buyers pay for the works and their delivery at checkout (each artist's courier or pickup price, as the buyer chose; `db/015`). The flow is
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
whether payouts connected) and emailed to the gallery (see
[Email](#email-google-workspace)). Staging emails are subjected `[staging]`.

Without the SMTP secrets nothing is sent, and the row says `notified = false`.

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
