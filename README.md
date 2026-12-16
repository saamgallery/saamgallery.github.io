# SAAM — staging

The SAAM Gallery website, rebuilt on the **unframe** stack — plain HTML/CSS/JS
composed into a single static `index.html`, no framework, no npm, no bundler,
deployed to **GitHub Pages**.

SAAM is a Cape Town gallery of six artists sharing one wall. Every work hangs in
the physical gallery and is available to acquire or enquire after.

This is the **staging** repo: every branch pushed here becomes the staging site,
and merging into `main` also ships it to production —
[`saamgallery/saamgallery.github.io`](https://github.com/saamgallery/saamgallery.github.io)
(see [Deployment](#deployment)).

## Build

```bash
make dev    # offline build → ui/dist/index.html (+ ui/dist/img)
make stg    # online build against Supabase, for the staging site
make prd    # online build for production (saam.gallery)
make clean  # remove the output
```

No dependencies to install — `make`, `awk` and `sed` are all it needs. Open
`ui/dist/index.html` in a browser (the stg build must be served over http from
an allowed origin — Live Server on `:5500` works; see `supabase/README.md`).

| | `dev` | `stg` | `prd` |
| --- | --- | --- | --- |
| Back end | none — `//online` code stripped | Supabase | Supabase |
| Data | `localStorage`, seeded from `ui/demo.js` | the database (env `0`); `localStorage` is a cache | the database (env `1`) |
| Studio | staging-only artist picker, no login | staging-only artist picker, no login | artist signs in; own profile only |
| Search engines | — | `noindex` meta + `robots.txt` `Disallow: /` | indexable, `robots.txt` `Allow: /` |

`prd` deletes every line ending `//staging`, which is what turns the picker off.

### Online and offline in one codebase

Code that talks to the back end sits between `//online-start` and
`//online-end` (or on a line ending `//online`). `make dev` deletes those lines,
leaving the pure `localStorage` site. Where a handler has both paths, the
online one comes first and ends in `return;`, and the offline fallback follows:

```js
function saveWork(event) {
    //online-start
    studioCall("update_work", …).then(…);
    return;
    //online-end
    saveLocal("works", …);                 // dev only
}
```

Staging-only behaviour hangs off `STAGING`, set by a line ending `//staging`
that `make prd` deletes. The publishable key in
`ui/layout.js` is meant to ship in the page; RLS and the edge functions do the
guarding.

## How the build works

The unframe composer (`make/tpl.mk`) is an `awk` macro that streams a source
file and, wherever a line contains a token, splices in the mapped file's contents
at that line's indentation. It runs twice:

```
ui/layout.js   + make/js.map   →  ui/dist/index.js     (core, seed, components)
ui/layout.html + make/web.map  →  ui/dist/index.html   (CSS + that JS, inlined)
```

`stg` composes the JS with `make/js.map` minus the `{{demo-js}}` line, so the
seed never reaches staging, then `sed`s `DB_ENV` to `0` and the robots meta to
`noindex`.

`ui/dist/index.html` is the whole site — one file, plus `ui/dist/img`.

## Structure

```
Makefile                  build targets (dev, stg, clean)
make/tpl.mk               the awk compose macro (vendored from the unframe kit)
make/js.map               token → file map for ui/layout.js
make/web.map              token → file map for ui/layout.html
ui/layout.html            page shell: head, mount points, the two tokens
ui/layout.css             the whole stylesheet
ui/layout.js              JS shell: data layer, shared helpers, view switching
ui/reactivity.js          the reactive core — reactive() + mount()
ui/demo.js                the localStorage seed (the gallery's current roster)
ui/comps/header.js        sticky bar, brand mark, held-works count
ui/comps/gallery.js       home: hero, a row per artist, about
ui/comps/artist.js        artist detail: the hang, then the price list
ui/comps/lightbox.js      one work, large, over the page
ui/comps/cart.js          held collection → checkout → confirmation
ui/comps/enquiry.js       enquiry form, for a work or an artist's studio
ui/comps/studio.js        artist studio: sign-in, passwords, accepting the artist terms, an artist's details, add/edit/delete their works
ui/comps/admin.js         /admin: the gallery approves or declines applications (approval invites the artist)
db/NNN_*.sql              the Supabase schema and catalogue seed, applied in order
supabase/functions/       edge functions: track-visit, enquiry, order, payment, paystack-webhook, studio, work-image, apply, admin (+ _shared)
supabase/config.toml      verify_jwt per function
supabase/README.md        back-end setup: schema, functions, secrets, artist accounts
ui/img/                   static assets, copied into the build
design/                   the design files this rebuild works from
```

## Components

Each component is one `.js` file holding a **pure template** (state in, HTML
string out), a single `mount()` into a global named after the component, and its
handlers. Handlers mutate the global; the mutation re-renders it.

```js
function galleryTemplate(state) { … }                 // pure: no DOM access
var gallery = mount(document.getElementById("gallery"),
                    { visible: true, artists: [] }, galleryTemplate);
function openArtist(id) { gallery.visible = false; artist.current = id; }
```

To add a component `foo`: create `ui/comps/foo.js`, add a mount point to
`ui/layout.html`, add `/* {{foo-js}} */` to `ui/layout.js` in load order, and
`{{foo-js}}:ui/comps/foo.js` to `make/js.map`.

## Data models

In the browser: one `localStorage` key per model, holding that model's JSON
array. Relations are ids, joined in the component code rather than in storage.
In `dev`, ids are local and monotonic via `nextLocalId()`; in `stg`, `artists`
and `works` are a cache of the database (refreshed on every load, updated from
what the `studio` function returns), and their ids are the database's.

In Supabase (`db/*.sql`): every table has a `BIGSERIAL id`. `artists` and
`works` are public content, readable with the publishable key; everything else
is private (RLS on, no policies) and written only by the edge functions.

**Staging and production share one database, separated by `env`** —
`SMALLINT`, `0` staging, `1` production — on every table except
`rate_limits` and `order_items` (which belongs to an env-stamped order). Each
build reads and writes only its own rows: the catalogue fetch filters
`env=eq.<DB_ENV>`, and the edge functions scope every lookup and insert to the
caller's env, taken from the origin (`staging.saam.gallery` → 0,
`saam.gallery` → 1), falling back to the build's `DB_ENV` stamp for any other
origin (Live Server, or the old github.io address). So the two
environments have **separate catalogues**: an artist's edit on staging never
reaches the live site, and an order or enquiry can only name its own env's
works. Production's catalogue started as a copy of staging's, with new ids.

### `artists`

| field | type | notes |
| --- | --- | --- |
| `id` | integer | primary key |
| `env` | smallint | DB only: `0` staging, `1` production |
| `name` | text | e.g. "Thandi Mokoena" |
| `medium` | text | the artist's medium, e.g. "Oil on linen" |
| `based` | text | city; also where buyers collect a self-pickup order ("Self pickup in Cape Town") |
| `instagram` | text | handle, stored with the leading `@` |
| `short` | text | one line, shown on the home row |
| `bio` | text | paragraph, shown on the artist page |
| `courier` | boolean | buyers can have the work couriered; default `true` |
| `courier_price` | integer | rands, charged once per order for this artist's works; `0` is free (in the price) |
| `pickup` | boolean | buyers can collect from the artist ("self pickup"); default `false`. At least one of `courier` and `pickup` is always on. Rows cached before these fields existed count as courier at R0 |
| `pickup_price` | integer | rands, as `courier_price` |
| `user_id` | uuid, nullable | DB only, **private** → `auth.users.id`, the artist's login; unique per `env` (one login can own the artist's staging and production rows). Not in the public column grant |
| `created_at`, `updated_at` | timestamptz | DB only |

### `works`

| field | type | notes |
| --- | --- | --- |
| `id` | integer | primary key |
| `env` | smallint | DB only: `0` staging, `1` production — always its artist's |
| `artist_id` | integer | → `artists.id` |
| `title` | text | |
| `year` | text | year made |
| `medium` | text | this work's medium, which may differ from the artist's |
| `size` | text | free text: "140 × 110 cm", "52 cm high" |
| `sell_original` | boolean | the original is for sale (there is only ever one); default `true`. Rows cached before this field existed count as `true` |
| `price` | integer | the original's price, rands, unformatted; at least R200 when `sell_original` |
| `available` | boolean | the original is unsold. `false` renders as "Original · Sold"; set by a paid order or by the artist ("The original has been sold") |
| `sell_prints` | boolean | prints of the work are for sale; default `false` |
| `print_price` | integer | one print, rands; at least R200 when `sell_prints` |
| `prints_available` | integer | prints left to sell; a paid order takes its prints off. `0` renders as "Prints · Sold out" |
| `nudity` | boolean | marked by the artist as containing nudity; held for the review panel |
| `review` | text | `none`, `pending`, `approved` or `rejected`; only `none` and `approved` are public |
| `image` | text, nullable | the photograph: a path in the `artworks` storage bucket (`<env>/<work id>/<uuid>.jpg`) online, or a small JPEG data URL in `dev`. Null → the labelled placeholder frame |
| `created_at`, `updated_at` | timestamptz | DB only |

Order within an artist is the seeded order (new works are appended); the home
row shows the first three.

### `cart_items`

The visitor's held works: one row per work and kind. Held at most once
per (`work_id`, `kind`).

| field | type | notes |
| --- | --- | --- |
| `id` | integer | primary key |
| `work_id` | integer | → `works.id` |
| `kind` | text | `original` or `print`; a row without one (saved before prints) is the original |
| `qty` | integer | prints held, 1 up to the work's `prints_available`; always 1 for the original |

Written on every add, remove and quantity change, and cleared when a confirmed
order is dismissed. Deleting a work in the studio also removes any `cart_items`
row pointing at it. On load, and whenever the catalogue arrives, any row that can
no longer be bought (the work gone, the original sold, the prints sold out) is
dropped, and print quantities are cut to what is left. Browser only —
the database never sees a cart, only the `orders` it becomes.

### `bank_accounts` / `artist_bank_accounts`

Where an artist is paid. In the browser (`dev` only) the `bank_accounts` key; in
the database the private `artist_bank_accounts` table, one row per artist,
which only the `studio` function reads or writes. The studio only ever shows
it masked: bank, account type, holder and the last four digits.

| field | type | notes |
| --- | --- | --- |
| `id` | integer | primary key |
| `env` | smallint | DB only: `0` staging, `1` production — its artist's |
| `artist_id` | integer | → `artists.id`, unique, cascade |
| `account_holder` | text | |
| `bank` | text | the bank's name: from Paystack's South African bank list online, the studio's own list in `dev` |
| `bank_code` | text, nullable | DB only: Paystack's code for the bank, which a subaccount needs |
| `account_number` | text | digits only, 6–16 |
| `account_type` | text | `cheque`, `savings` or `business` |
| `paystack_subaccount` | text, nullable | DB only: the artist's Paystack subaccount code, made when the account is saved (or at their next sale) in an env with a Paystack key. A new account gets a new subaccount, and the old one is deactivated |
| `paystack_verified`, `paystack_account_name` | boolean, text | DB only: what Paystack said of the account when it made the subaccount |
| `created_at`, `updated_at` | timestamptz | DB only |

### `bank_account_changes` (DB only)

One row each time an artist saves payout details; the gallery is also emailed
(see `supabase/README.md`, "Change notices"). Never a whole account number.

| field | type | notes |
| --- | --- | --- |
| `id` | bigint | primary key |
| `env` | smallint | `0` staging, `1` production |
| `artist_id` | bigint | → `artists.id`, cascade |
| `changed_at` | timestamptz | |
| `old_bank`, `old_last4` | text, nullable | the account before; null for a first save |
| `new_bank`, `new_last4`, `account_holder` | text | the account saved |
| `signed_in` | boolean | false: staging's no-login studio |
| `ip_hash` | text | the caller's hashed IP |
| `connected` | boolean | a Paystack subaccount was made |
| `notified` | boolean | the gallery's email was sent |

### `enquiries` (DB only)

| field | type | notes |
| --- | --- | --- |
| `id` | bigint | primary key |
| `env` | smallint | `0` staging, `1` production |
| `session_id` | bigint | → `sessions.id`, cascade |
| `work_id` | bigint, nullable | → `works.id`; set for a work enquiry |
| `artist_id` | bigint, nullable | → `artists.id`; the work's artist, or the studio's |
| `subject` | text | built by the function: "Title — Artist" or "Studio enquiry — Artist" |
| `name`, `email`, `message` | text | from the form |
| `created_at` | timestamptz | |

### `orders` and `order_items` (DB only)

| `orders` field | type | notes |
| --- | --- | --- |
| `id` | bigint | primary key |
| `env` | smallint | `0` staging, `1` production |
| `session_id` | bigint | → `sessions.id`, cascade |
| `name`, `email`, `address`, `city`, `country` | text | from checkout; the address fields are `''` when every artist on the order is collected from |
| `total` | integer | rands, summed by the function from the works' prices plus `delivery_total` — what Paystack charges |
| `delivery` | jsonb | `[{ artist_id, method, price, city? }]`, one per artist on the order: `courier` or `pickup`, its price (rands), and for a pickup the `city` the buyer collects in (the artist's `based`), all at order time |
| `delivery_total` | integer | rands, the sum of `delivery` prices |
| `artists_notified_at` | timestamptz, nullable | when the sale emails — each artist's part, and the buyer's confirmation — were sent (see below); set once |
| `status` | text | `pending` (sent to Paystack), `paid`, `oversold` (paid, but a work sold first — refund it), `mismatch` (Paystack's amount or currency differed — check it), or `invoiced` (placed before payments) |
| `reference` | text, unique | the Paystack transaction reference, `saam-<env>-<uuid>`; null on `invoiced` orders |
| `paystack_id` | bigint | Paystack's transaction id |
| `paid_cents`, `fees_cents` | bigint | what Paystack charged, and its fee, in cents |
| `channel` | text | how the buyer paid: `card`, `eft`, … |
| `paid_at` | timestamptz | |
| `split` | jsonb, nullable | the split sent to Paystack: `[{ subaccount, artist_id, share }]`, `share` in cents; null when nobody on the order was paid out automatically |
| `created_at` | timestamptz | |

| `order_items` field | type | notes |
| --- | --- | --- |
| `id` | bigint | primary key |
| `order_id` | bigint | → `orders.id`, cascade |
| `work_id` | bigint, nullable | → `works.id`, set null if the work is deleted |
| `kind` | text | `original` or `print` |
| `quantity` | integer | prints bought; 1 for the original |
| `title`, `price` | text, integer | snapshot at order time; `price` is for one (the original, or one print) |

`orders.total` is the sum of `price × quantity`, plus `delivery_total`.

**Delivery.** Each artist chooses in the studio how buyers get their work —
courier, self pickup, or both — and prices each (0 for free). The price is
per order, not per work: one parcel or one collection per artist. In the
cart, under the works, the buyer picks one option for each artist on the order
(an artist with one option just shows it); the total adds the fees, and
checkout asks for a shipping address only when something is couriered. The
`order` function checks each choice against the artist's row and prices it
itself, and the fee goes to the artist in full: no commission.

**Payment (stg / prd).** Checkout charges the works' total and
the delivery through **Paystack**; prices include packing. The
`order` function stores the order as `pending` and sends the buyer to
Paystack's payment page. Paystack then notifies `paystack-webhook`, and brings the buyer back
to the site with `?reference=…`, where the cart asks `payment` how it went.
Whichever arrives first settles the order through the `mark_order_paid()` SQL
function. It marks the order `paid`, **marks each original bought as sold**
(`available = false`) and **takes each print bought off `prints_available`**.
It does this once, with locks, so two buyers can't both get the one original
or the last prints: whoever pays later becomes `oversold`, for the gallery to
refund. **Sale emails:** once an order is `paid`, each artist on it is emailed
their part (`_shared/sale.ts`): the works and prices, the buyer's delivery
choice — the name and address to courier to, or the city they collect in —
the buyer's email (replying reaches them) and the payout. Whichever of
`payment` and `paystack-webhook` settles first claims `artists_notified_at`,
so it is sent once. An artist with no login gets theirs sent to the gallery.
The buyer is emailed a confirmation at the same time: what they bought from
each artist, how each part reaches them (courier to their address, or self
pickup in the artist's city, and what the artist does next), and the works,
delivery and total. Replying to it reaches the gallery. **Split payments:** each artist on the order who has a Paystack
subaccount (see `bank_accounts`) is sent their lines' total less SAAM's 10%
commission, plus their delivery fee in full, as a flat share. Paystack's fee is borne by everyone in proportion
to what they receive (`bearer_type: all-proportional`), and the rest settles to SAAM. A work whose
artist has no subaccount can't be bought, so SAAM never holds an artist's share.
Until an env has its Paystack key (production, before the live account is
approved), checkout says purchases open soon and `order` takes nothing. Staging uses Paystack's **test** key and production the **live** key,
so staging never takes real money. A checkout that is cancelled or abandoned
stays `pending` and leaves the works available. No card details reach SAAM.
In `dev` the order is only acknowledged in the browser. See
`supabase/README.md` for the keys and the webhook.

### `sessions`, `page_views`, `rate_limits` (DB only)

The unframe kit's shared tables, unchanged: one `sessions` row per browser
(`token` uuid from `localStorage`, `env`, salted `ip_hash`, coarse geo, user
agent, `first_seen`/`last_seen`), one `page_views` row per load
(`env`, `session_id`, `page`, `referrer`, `created_at`), and the fixed-window
`rate_limits` counter behind `rate_limit_hit()`. See `db/001_shared.sql`.

## The artist studio

`ui/comps/studio.js`, reached from **Artist studio** in the footer, is where an
artist maintains their own record: their `artists` row (name, Instagram,
medium, city, the home-page line, the bio, and their delivery options), full create/edit/delete of their
`works` rows, and their payout bank account. Changes show on the public pages straight away.

- **What a work sells.** *Selling the original* asks for its price and has
  *The original has been sold*. *Selling prints* asks for a print's price and
  how many are left. Unticking either hides its fields. A work may sell both, one
  or neither ("Not for sale"). Every price is at least R200.
- **Delivery.** *Courier delivery* and *Self pickup in &lt;city&gt;*, each with a price in
  rands (0 is free). Ticking both lets the buyer choose; at least one must
  stay ticked. The price is charged once per order and paid to the artist in full.
  The pickup city is the artist's *Based in*; the label follows it as it is typed.
- **Payouts.** Account holder, bank, account number and account type. Once
  saved it is shown masked, and *Change bank details* replaces it.

- **prd** — the artist must sign in with email and password (Supabase Auth
  over plain `fetch`; tokens in `localStorage["studio_auth"]`, refreshed before
  they expire). The `studio` edge function says which artist the login belongs
  to and makes every change, only ever to that artist's rows. There is no
  sign-up: the gallery approves an application at `/admin`, which emails the
  artist an invite, and the artist chooses their own password on `/studio`.
  The sign-in has **Forgot password?**, and **Account** in the studio changes
  the password (see `supabase/README.md`, "Artists joining").
- **stg and dev** — no sign-in. The studio opens on a picker of every artist,
  marked **Staging only**, so anyone testing can work as any artist. Online, the
  `studio` function allows a login-free request only for staging rows (env `0`);
  production rows always need the artist's own login. Staging is `noindex`, but
  anyone who finds it can edit the staging catalogue — that is the trade.

Everything past the picker or sign-in works from `studio.artistId` alone.

## The demo seed

`ui/demo.js` populates each model's key **only when that key is missing**, so a
visitor lands on a populated gallery and nothing they have already done is
overwritten. Its rows are the gallery's current roster and are the offline
build's data. When an online build exists it reads the real back end instead and
`{{demo-js}}` stays out of its map.

## Addresses

Every view has its own path, so an artist or a single work can be linked to:

| path | shows |
| --- | --- |
| `/` | the gallery |
| `/thandi-mokoena` | an artist |
| `/thandi-mokoena/afternoon-held` | that artist's page with the work open |
| `/studio` | the studio (picker on staging, sign-in on production) |
| `/pricing` | the two packages for artists (Free and Unlimited) |
| `/apply` | the application form; a package's Join button opens it with that package chosen |
| `/terms` | the terms and conditions, linked from the footer |
| `/artist-terms` | the artist terms, which every artist accepts when they first choose a password; linked from the footer while an artist is signed in |

- **Slugs** come from the artist's name and the work's title. If two works by
  one artist share a title, the later one (by id) gets `-2`. Renaming an artist
  or a work changes its address, so old links to it fall back to the gallery
  (an unknown work falls back to its artist).
- **Router** — `applyRoute()` in `ui/layout.js` reads the address on load,
  when the catalogue arrives, and on Back/Forward. Opening a view pushes its
  path; closing a work steps back, so Close and the Back button agree. Page
  titles follow the view.
- **Base path** — each build writes a `<base href>`: `/ui/dist/` for `dev`
  (Live Server at the repo root), `/` for `stg` and `prd`, which are served
  from the root of `staging.saam.gallery` and `saam.gallery`.
- **GitHub Pages has no routing**, so the build also publishes the page as
  `404.html`, which Pages serves for any path without a file. Two effects: deep
  links work everywhere on Pages, but they arrive with HTTP status 404, which
  search engines won't index. Before production SEO matters, the `prd` build
  should also write a real `<artist>/index.html` (and work pages) per catalogue
  entry.
- **Locally**, Live Server has no such fallback, so reloading on a deep path
  404s there; navigate from the home page instead. Opened from disk (`file://`)
  there are no paths at all, only views.

## Images

Artists add a photograph to a work from the studio's work form. `frame()` in
`ui/layout.js` shows it, or the labelled placeholder frame when there is none.

- **stg / prd** — the browser checks the photo is more than 400px wide, then
  scales it to at most 1200px wide (applying its EXIF rotation, so phone
  pictures stand upright) to keep the upload small, and posts it to the
  `work-image` edge function. The function decodes it, refuses one 400px wide
  or less (422), resizes it to **400px wide** (to discourage copying, as the
  terms say), shrinks it by averaging (an area filter: ImageScript's own resize samples only the nearest pixel, which breaks up fine lines), re-encodes it as **JPEG (quality 90)**, and stores it in the public `artworks` bucket under a fresh name
  (so no cache serves an old picture). It deletes the image it replaces, and
  deleting a work deletes its image.
- **dev** — no back end, so the photo is scaled to 400px wide in the browser and kept
  as a data URL in `localStorage` (which holds only a few MB in all).

## Deployment

Two repos, one workflow. `.github/workflows/pages.yml` is committed
**identically** to this repo and to the production repo,
`saamgallery/saamgallery.github.io`, and branches on `github.repository`:

| Repo | Branch | What happens |
| --- | --- | --- |
| `staging.saamgallery` | any | `make stg`, deploy to the staging Pages site |
| `staging.saamgallery` | `main` | the above, then **promote**: push `HEAD` to the production repo's `main` |
| `saamgallery.github.io` | `main` | `make prd`, deploy to the production Pages site |
| `saamgallery.github.io` | other | `make prd` as a build check, no deploy |

- **Every branch overwrites staging.** A repo has one Pages deployment, so the
  most recent push — on whatever branch — is what is live on staging. Deploys
  are serialised, so two branches never deploy at once; a newer push to the same
  branch cancels the older run.
- **Merging into `main` ships to production.** `promote-prod` waits for the
  staging build to pass, then fast-forwards the production repo's `main`, whose
  own run builds `make prd` and deploys it. The push is never forced: if the
  production repo's history has diverged it is rejected, which is the signal to
  look rather than overwrite.
- The builds need no secrets — the Supabase URL and publishable key are in
  `ui/layout.js`. Only the promotion needs one: `PROD_DEPLOY_KEY` (below).
- Keep the two workflow files identical. Promotion carries this repo's copy into
  production, so a production-only edit would be overwritten on the next merge.

### One-time repo setup, done by hand

**Staging repo** — two settings, both needing repo admin. The workflow cannot apply either
itself: `configure-pages` with `enablement: true` was tried and the Actions
`GITHUB_TOKEN` is refused ("Resource not accessible by integration").

1. **Settings → Pages → Source: GitHub Actions.** Without it every run fails
   at `configure-pages` with "Get Pages site failed".
2. **Settings → Environments → `github-pages` → Deployment branches and
   tags → No restriction.** Enabling Pages creates this environment limited
   to the default branch, which is the opposite of what a staging repo wants:
   the `deploy-staging` job names that environment, so on any other branch it
   is refused before its first step — a job that fails in about a second with
   no logs at all. Allowing every branch is what makes "every branch deploys
   to staging" true. (Narrowing it to a pattern works too, but then a branch
   outside the pattern silently stops deploying.)

**Production repo** (`saamgallery.github.io`):

1. **Settings → Pages → Source: GitHub Actions.** Its `github-pages`
   environment can stay limited to the default branch — only `main` deploys.
2. **A deploy key for the promotion.** Generate a key pair
   (`ssh-keygen -t ed25519 -f prod_deploy -N ""`), add `prod_deploy.pub` to the
   production repo under **Settings → Deploy keys** with **Allow write access**,
   and store the private `prod_deploy` in *this* repo as the Actions secret
   **`PROD_DEPLOY_KEY`**. Then delete both files.

After these, pushes deploy unattended and merges to `main` reach production.

**Custom domains** — staging at `staging.saam.gallery`, production at
`saam.gallery`. Staging must have its own domain before production gets
`saam.gallery`: an org's `<org>.github.io` domain also carries that org's
project sites, so without one staging would be served at
`saam.gallery/staging.saamgallery/`, where the edge functions would take it
for production (env from the origin).

1. **DNS, at the registrar.** Leave `MX` and other non-web records alone.
   - `saam.gallery` → four `A` records: `185.199.108.153`, `185.199.109.153`,
     `185.199.110.153`, `185.199.111.153` (optionally the `AAAA`s
     `2606:50c0:8000::153` … `8003::153`).
   - `www.saam.gallery` → `CNAME` `saamgallery.github.io.`
   - `staging.saam.gallery` → `CNAME` `saamgallery.github.io.`
2. **Staging repo → Settings → Pages → Custom domain:** `staging.saam.gallery`.
3. **Production repo → Settings → Pages → Custom domain:** `saam.gallery`.
   GitHub then redirects `saamgallery.github.io` and `www.saam.gallery` to it.
4. **Enforce HTTPS** on both, once GitHub has issued the certificates.
5. **Optional: verify the domain** for the org (org Settings → Pages →
   Verified domains, a `TXT` record), so no other GitHub account can claim
   `saam.gallery` or its subdomains.

The builds write the same hostnames into `ui/dist/CNAME`; an Actions deploy
ignores that file, so Settings is what counts.

## Where this goes next

In rough order, each step earning its place before it is taken:

1. **Photographs** of the works, replacing the placeholder frames.
1. **Artist payouts through Paystack** — a subaccount per artist and a split
   on each transaction, so the 10% commission and Paystack's fee are taken
   automatically. Today the whole payment settles to the gallery's account.
2. **Retire the github.io origin** — once `saam.gallery` and
   `staging.saam.gallery` are confirmed live, drop
   `https://saamgallery.github.io` from `ALLOWED_ORIGINS` in
   `supabase/functions/_shared/common.ts` and redeploy the functions.

See `.claude/skills/unframe/SKILL.md` for how each of those is done.

## The design source

`design/` holds the design files this rebuild works from — `Saam Gallery.dc.html`
and its two runtime scripts. They are the reference, not part of the build: the
copy, the roster, the palette and the layout in `ui/` all come from there.
