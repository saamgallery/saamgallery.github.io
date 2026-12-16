/* ============================================================
   SAAM — layout.js
   The shell the composer wraps around every component: the reactive
   core, the localStorage data layer, the demo seed, shared helpers,
   then the components themselves.
   ============================================================ */

/* {{reactivity-js}} */

/* ---- The data layer ----
   One localStorage key per model, holding that model's JSON array.
   Relations are ids (works.artist_id → artists.id), joined in the
   component code rather than in storage. Ids are local and monotonic,
   mirroring what a database auto-increment would hand back, so the
   same component code keeps working when a back end lands behind the
   //online markers. See the models table in the README. */

function loadLocal(model) {
    try {
        return JSON.parse(localStorage.getItem(model)) || [];
    } catch (e) {
        return [];                      // storage blocked or corrupt → empty
    }
}

function saveLocal(model, rows) {
    try {
        localStorage.setItem(model, JSON.stringify(rows));
    } catch (e) { /* storage blocked → the page still works, nothing persists */ }
}

function nextLocalId(model) {
    return loadLocal(model).reduce(function (max, row) {
        return row.id > max ? row.id : max;
    }, 0) + 1;
}

/* {{demo-js}} */

/* ---- The online back end ----
   Supabase: the catalogue is read straight from PostgREST (it is public
   content), and every write goes through an edge function. All of it
   sits between //online markers, so `make dev` strips it and leaves the
   localStorage site.
   The publishable key is meant to ship in the page; RLS does the
   guarding. `make stg` rewrites DB_ENV to 0 (staging). */

/* STAGING: the studio opens on a picker of artists, no sign-in needed.
   Lines ending //staging are deleted by `make prd`, so production
   always asks an artist to sign in and never shows the picker. */
var STAGING = false;
STAGING = true; //staging

/* ONLINE: true in the online builds, which take payment through Paystack
   at checkout; `make dev` deletes the line, leaving the offline copy. */
var ONLINE = false;
ONLINE = true; //online
//online-start
var SUPABASE_URL = "https://dfetvuridflamauzmqoa.supabase.co";
var SUPABASE_KEY = "sb_publishable_Rm7PfNJ3CqjlZ7EBLStp6g_CUMITDbH";
var DB_ENV = 1;

/* The browser's random session token, sent with every write. */
function sessionToken() {
    var token = null;
    try { token = localStorage.getItem("session_token"); } catch (e) { /* blocked */ }
    if (!token) {
        token = crypto.randomUUID();
        try { localStorage.setItem("session_token", token); } catch (e) { /* blocked */ }
    }
    return token;
}

/* POST to an edge function. Resolves with the parsed body; rejects
   with { status, body } so callers can tell a 409 from a 429. */
function callFunction(name, body, accessToken) {
    return fetch(SUPABASE_URL + "/functions/v1/" + name, {
        method: "POST",
        headers: {
            "apikey": SUPABASE_KEY,
            "Authorization": "Bearer " + (accessToken || SUPABASE_KEY),
            "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
    }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
            if (!res.ok) throw { status: res.status, body: data };
            return data;
        });
    });
}

/* Refresh the localStorage cache of the catalogue from the database —
   this build's rows only (staging and production keep separate
   catalogues, told apart by `env`). The components keep reading through
   loadLocal(), so the cache is the only thing that changes; if the
   fetch fails, the last copy stands. */
function loadCatalogue() {
    function get(path) {
        return fetch(SUPABASE_URL + "/rest/v1/" + path, { headers: { "apikey": SUPABASE_KEY } })
            .then(function (res) {
                if (!res.ok) throw new Error(path + " " + res.status);
                return res.json();
            });
    }
    return Promise.all([
        get("artists?select=id,name,medium,based,instagram,short,bio,courier,courier_price,pickup,pickup_price&env=eq." + DB_ENV + "&order=id"),
        get("works?select=id,artist_id,title,year,medium,size,price,available,sell_original,sell_prints,print_price,prints_available,image&env=eq." + DB_ENV + "&order=id")
    ]).then(function (rows) {
        saveLocal("artists", rows[0]);
        saveLocal("works", rows[1]);
    }).catch(function () { /* offline or down → keep the cached copy */ });
}

function trackVisit() {
    callFunction("track-visit", {
        token: sessionToken(), env: DB_ENV,
        page: location.pathname, referrer: document.referrer || null
    }).catch(function () {});   // never blocks or affects the page
}
//online-end

/* Replace one row (matched by id) in a model's cache, or append it. */
function putLocal(model, row) {
    var rows = loadLocal(model);
    var found = false;
    rows = rows.map(function (r) {
        if (r.id !== row.id) return r;
        found = true;
        return row;
    });
    if (!found) rows.push(row);
    saveLocal(model, rows);
}

/* ---- Shared helpers ---- */

/* Rands, thin-space grouped: R 186 000 — the gallery's price style. */
function rand(amount) {
    return "R " + Number(amount).toLocaleString("en-ZA").replace(/[,\s]/g, " ");
}

/* Whether a work hangs on the public wall: not one held for (or
   turned down by) the nudity review. The database already hides those
   from visitors; this covers the artist's own browser, whose cache also
   holds what the studio saved. */
function onWall(work) {
    return !work.review || work.review === "none" || work.review === "approved";
}

/* An artist's works, in the order they were seeded: the public ones,
   or every one (`all`, for the studio). */
function worksOf(artistId, all) {
    return loadLocal("works").filter(function (w) {
        return w.artist_id === artistId && (all || onWall(w));
    });
}

/* The public roster: an artist joins it with their first work on the
   wall, so a newly approved artist's empty page isn't listed. */
function rosterArtists() {
    return loadLocal("artists").filter(function (a) { return worksOf(a.id).length > 0; });
}

function artistOf(work) {
    return loadLocal("artists").filter(function (a) { return a.id === work.artist_id; })[0];
}

function workById(id) {
    return loadLocal("works").filter(function (w) { return w.id === id; })[0];
}

/* A work's photograph URL, or "" when it has none. Online, `image` is
   a path in the public `artworks` bucket; in dev it is a small data
   URL kept in localStorage. */
function imageUrl(work) {
    if (!work.image) return "";
    if (work.image.indexOf("data:") === 0) return work.image;
    //online-start
    return SUPABASE_URL + "/storage/v1/object/public/artworks/" + work.image;
    //online-end
    return "";
}

/* A hung work: its photograph, or until there is one, a labelled
   placeholder at the frame's height. */
function frame(work, cssHeight, cursor) {
    var src = imageUrl(work);
    var inner = src
        ? '<div class="frame__slot frame__slot--image">' +
              '<img src="' + esc(src) + '" alt="' + esc(work.title) + '" loading="lazy">' +
          '</div>'
        : '<div class="frame__slot"><span>' + esc(work.title) + '</span></div>';
    return '<div class="frame" style="height:' + cssHeight + ';cursor:' + cursor + '">' + inner + '</div>';
}

/* The width of a picked image, in pixels, as it stands upright. */
function imageWidth(file) {
    return createImageBitmap(file).then(function (bitmap) { return bitmap.width; });
}

/* Scale a picked photo down to at most `maxWidth` pixels wide in the
   browser and re-encode it as JPEG. createImageBitmap applies the
   photo's EXIF rotation, so phone pictures arrive upright. */
function shrinkImage(file, maxWidth, quality) {
    return createImageBitmap(file).then(function (bitmap) {
        var width = Math.round(bitmap.width * Math.min(1, maxWidth / bitmap.width));
        var height = Math.round(bitmap.height * width / bitmap.width);
        // halve step by step, then the last step to size: one big jump
        // skips pixels and breaks up fine lines
        var source = bitmap, sw = bitmap.width, sh = bitmap.height;
        while (sw / 2 >= width) {
            var half = document.createElement("canvas");
            half.width = Math.round(sw / 2);
            half.height = Math.round(sh / 2);
            var hc = half.getContext("2d");
            hc.imageSmoothingQuality = "high";
            hc.drawImage(source, 0, 0, sw, sh, 0, 0, half.width, half.height);
            source = half; sw = half.width; sh = half.height;
        }
        var canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        var ctx = canvas.getContext("2d");
        ctx.fillStyle = "#fff";                  // a transparent PNG goes on white, not black
        ctx.fillRect(0, 0, width, height);
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(source, 0, 0, sw, sh, 0, 0, width, height);
        return new Promise(function (resolve, reject) {
            canvas.toBlob(function (blob) {
                if (blob) resolve(blob); else reject(new Error("encode"));
            }, "image/jpeg", quality);
        });
    });
}

/* The SAAM mark: five figures, overlapping. The thin gap between them
   is drawn in --mark-gap, which must match whatever the mark sits on. */
function brandMark(size) {
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 100 100" fill="currentColor" stroke="var(--mark-gap, var(--paper))" stroke-width="3.9" role="img" aria-label="SAAM">' +
        '<rect x="48.6" y="27.4" width="16.9" height="53.1" rx="8.5" ry="9.5"/><circle cx="57.6" cy="17.4" r="11.5"/>' +
        '<rect x="71.4" y="35.7" width="19.1" height="41" rx="9.5" ry="11"/><circle cx="80.6" cy="24.4" r="13.7"/>' +
        '<rect x="56.3" y="57.3" width="17.8" height="40.4" rx="8.9" ry="9.9"/><circle cx="65.4" cy="45.8" r="12"/>' +
        '<rect x="30.8" y="22.6" width="16.9" height="53.1" rx="8.5" ry="10.1"/><circle cx="39.9" cy="12.5" r="10.5"/>' +
        '<rect x="9.1" y="39.2" width="21" height="49.6" rx="10.2" ry="11.4"/><rect x="38.1" y="61.9" width="18" height="36.1" rx="9" ry="10.3"/>' +
        '<circle cx="47.6" cy="49.1" r="14.2"/><circle cx="20.1" cy="25.9" r="14.4"/>' +
    '</svg>';
}

/* The arrow on every back link. */
function backArrow() {
    return '<svg class="back__arrow" width="18" height="12" viewBox="0 0 18 12" fill="none" ' +
               'stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
               '<path d="M17 6H1.5" /><path d="M6.5 1L1.5 6l5 5" />' +
           '</svg>';
}

function workMeta(work) {
    return esc(work.medium) + " &middot; " + esc(work.size) + " &middot; " + esc(work.year);
}

/* ---- What a work offers ----
   A work may sell its original (one only: `available` false once it has
   sold), prints of it (`prints_available` left, at `print_price`), both,
   or neither. Rows cached before prints existed have no sell_original:
   those sell the original. */

function sellsOriginal(work) { return work.sell_original !== false; }
function sellsPrints(work)   { return !!work.sell_prints; }

/* Can a cart line of this kind still be bought? */
function offerOpen(work, kind) {
    return kind === "print" ? sellsPrints(work) && work.prints_available > 0
                            : sellsOriginal(work) && !!work.available;
}

function unitPrice(work, kind) {
    return kind === "print" ? work.print_price : work.price;
}

/* How an artist's buyers can get their work: [{ method, price }], courier
   first, each price in rands for the artist's whole share of an order.
   Rows cached before delivery options existed offer courier at R0 (their
   prices included delivery), and an artist always offers at least one. */
function deliveryOptions(a) {
    var out = [];
    if (!a || a.courier !== false) out.push({ method: "courier", price: (a && a.courier_price) || 0 });
    if (a && a.pickup) out.push({ method: "pickup", price: a.pickup_price || 0 });
    return out.length ? out : [{ method: "courier", price: 0 }];
}

function deliveryLabel(method, a) {
    return method === "pickup"
        ? (a && a.based ? "Self pickup in " + esc(a.based) : "Self pickup from the artist")
        : "Courier to your address";
}

/* "Free", or the price. */
function feeLabel(price) { return price ? rand(price) : "Free"; }

/* One line per thing on offer: "Original · R 186 000", "Prints · R 2 400 ·
   12 left", or their sold states. */
function offerLines(work) {
    var lines = [];
    if (sellsOriginal(work)) {
        lines.push("Original &middot; " + (work.available ? rand(work.price) : "Sold"));
    }
    if (sellsPrints(work)) {
        lines.push("Prints &middot; " + (work.prints_available > 0
            ? rand(work.print_price) + " &middot; " + work.prints_available + " left"
            : "Sold out"));
    }
    return lines.length ? lines : ["Not for sale"];
}

function priceLabel(work) {
    return offerLines(work).join("<br>");
}

/* ---- Addresses ----
   Every view has a path under the site's base (the <base href> the
   build writes): ""  home · "<artist>"  an artist · "<artist>/<work>"
   an artist with that work open · "studio" · "pricing" · "apply" · "terms" ·
   "artist-terms". Slugs come from names
   ("Afternoon, Held" → afternoon-held); a clash takes -2, -3 in id
   order. GitHub Pages has no routing, so the build also publishes the
   page as 404.html: any deep path loads it, and applyRoute() reads the
   path. Opened from disk (file://) there are no paths, only views. */

var BASE = new URL(document.baseURI).pathname;
var ROUTING = location.protocol !== "file:";
var SITE_TITLE = document.title;
var applyingRoute = false;

function slugify(text) {
    return String(text).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "untitled";
}

/* id → unique slug for a set of rows, in id order. `taken` reserves
   slugs the routes already use. */
function slugsFor(rows, label, taken) {
    var seen = {}, out = {};
    (taken || []).forEach(function (s) { seen[s] = true; });
    rows.slice().sort(function (a, b) { return a.id - b.id; }).forEach(function (row) {
        var base = slugify(label(row)), slug = base, n = 2;
        while (seen[slug]) slug = base + "-" + n++;
        seen[slug] = true;
        out[row.id] = slug;
    });
    return out;
}

function artistSlugs() { return slugsFor(loadLocal("artists"), function (a) { return a.name; }, ["studio", "pricing", "apply", "terms", "artist-terms", "admin"]); }
function workSlugs(artistId) { return slugsFor(worksOf(artistId), function (w) { return w.title; }); }

function artistPath(id) { return artistSlugs()[id] || ""; }
function workPath(work) { return artistPath(work.artist_id) + "/" + workSlugs(work.artist_id)[work.id]; }

/* Record a view's path in the address bar (unless the view is being
   shown *because of* the address bar), and title the tab to match. */
function go(path, replace) {
    if (ROUTING && !applyingRoute && BASE + path !== location.pathname) {
        history[replace ? "replaceState" : "pushState"](null, "", BASE + path);
    }
    titleFor();
}

function titleFor() {
    var w = lightbox.work && workById(lightbox.work);
    var a = artist.current && loadLocal("artists").filter(function (r) { return r.id === artist.current; })[0];
    document.title = w ? w.title + " — " + (artistOf(w) || {}).name + " — SAAM"
                   : a ? a.name + " — SAAM"
                   : studio.visible ? "Studio — SAAM"
                   : admin.visible ? "Admin — SAAM"
                   : pricing.visible ? "Pricing — SAAM"
                   : apply.visible ? "Apply — SAAM"
                   : terms.visible ? "Terms and conditions — SAAM"
                   : artistTerms.visible ? "Artist terms — SAAM"
                   : SITE_TITLE;
}

/* Show whatever the address bar names. Runs on load, after the
   catalogue arrives, and on back/forward. */
function applyRoute() {
    if (!ROUTING) return;
    var path = decodeURIComponent(location.pathname.indexOf(BASE) === 0
        ? location.pathname.slice(BASE.length) : location.pathname);
    var parts = path.replace(/^\/+|\/+$/g, "").replace(/^index\.html$/, "").split("/").filter(Boolean);

    applyingRoute = true;
    try {
        if (parts[0] === "studio") return showStudio();
        if (parts[0] === "pricing") return showPricing();
        if (parts[0] === "apply") return showApply();
        if (parts[0] === "terms") return showTerms();
        if (parts[0] === "artist-terms") return showArtistTerms();
        if (parts[0] === "admin") return showAdmin();
        var slugs = artistSlugs();
        var id = Object.keys(slugs).filter(function (k) { return slugs[k] === parts[0]; })[0];
        if (!id) return showHome();                 // home, or a name we don't know (yet)
        showArtist(Number(id));
        var ws = workSlugs(Number(id));
        var workId = Object.keys(ws).filter(function (k) { return ws[k] === parts[1]; })[0];
        var next = workId ? Number(workId) : null;
        if (lightbox.work !== next) {
            lightbox.work = next;
            lightbox.pushed = false;
        }
    } finally {
        applyingRoute = false;
        titleFor();
    }
}

window.addEventListener("popstate", applyRoute);

/* For <a href> links into the site: a plain click navigates in place;
   a modified click (new tab, new window) is left to the browser. */
function follow(event, view) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button === 1) return true;
    event.preventDefault();
    view();
    return false;
}

/* ---- Views ----
   The mounts share the page: `gallery` renders the artist index,
   `artist` the detail view, `studio` the artist's own workspace,
   `pricing` the packages for artists, `apply` the application form,
   `terms` the terms and conditions, `artistTerms` the artist
   agreement. Each
   renders nothing when it is not the current view, so switching is a
   few assignments. show*() switch the view; the go*() / open*() the
   page calls also move the address bar and the scroll. */

/* Every page-sized view off; each show*() then turns its own on. The
   lightbox is left alone: an artist's path can carry an open work. */
function hideViews() {
    gallery.visible = false;
    artist.current = null;
    studio.visible = false;
    pricing.visible = false;
    apply.visible = false;
    terms.visible = false;
    artistTerms.visible = false;
    admin.visible = false;
}

function showHome() {
    hideViews();
    lightbox.work = null;
    gallery.visible = true;
}

function showArtist(id) {
    hideViews();
    artist.current = id;
}

function showStudio() {
    hideViews();
    lightbox.work = null;
    studio.visible = true;
    resumeStudio();
}

/* The gallery's desk: applications. Not linked from the site. */
function showAdmin() {
    hideViews();
    lightbox.work = null;
    admin.visible = true;
    resumeAdmin();
}

function goHome() {
    showHome();
    go("");
    window.scrollTo({ top: 0 });
}

function openArtist(id) {
    showArtist(id);
    lightbox.work = null;
    go(artistPath(id));
    window.scrollTo({ top: 0 });
}

/* The studio opens on sign-in (prd) or the staging artist picker, or
   straight back into the artist already working. */
function openStudio() {
    showStudio();
    go("studio");
    window.scrollTo({ top: 0 });
}

function showPricing() {
    hideViews();
    lightbox.work = null;
    pricing.visible = true;
}

function showApply() {
    hideViews();
    lightbox.work = null;
    apply.sent = false;
    apply.error = "";
    apply.visible = true;
}

function showTerms() {
    hideViews();
    lightbox.work = null;
    terms.visible = true;
}

function openTerms() {
    showTerms();
    go("terms");
    window.scrollTo({ top: 0 });
}

function showArtistTerms() {
    hideViews();
    lightbox.work = null;
    artistTerms.visible = true;
}

function openArtistTerms() {
    showArtistTerms();
    go("artist-terms");
    window.scrollTo({ top: 0 });
}

/* The footer's "Artist terms" link shows while an artist is signed in
   (or, on staging and dev, working in a studio). */
function syncArtistFooter() {
    var link = document.getElementById("footer-artist-terms");
    if (link) link.hidden = !artistSignedIn();
}

/* plan: "free" or "unlimited", preselected on the form. */
function openApply(plan) {
    if (plan) apply.plan = plan;
    showApply();
    go("apply");
    window.scrollTo({ top: 0 });
}

function openPricing() {
    showPricing();
    go("pricing");
    window.scrollTo({ top: 0 });
}

function stopClick(event) { event.stopPropagation(); }

/* A field people never see; bots fill it, and the edge functions then
   quietly store nothing. */
function honeypot() {
    return '<input class="form__trap" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">';
}

/* {{header-js}} */
/* {{gallery-js}} */
/* {{artist-js}} */
/* {{lightbox-js}} */
/* {{cart-js}} */
/* {{enquiry-js}} */
/* {{studio-js}} */
/* {{pricing-js}} */
/* {{apply-js}} */
/* {{terms-js}} */
/* {{artist-terms-js}} */
/* {{admin-js}} */

/* ---- Start ---- */

function showSite() {
    gallery.artists = rosterArtists();
    // drop held works that have since sold or gone, and trim print counts
    cart.items = liveCartItems(loadLocal("cart_items"));
    persistCart();
    applyRoute();
}

function start() {
    document.getElementById("footer-mark").innerHTML = brandMark(30);
    //online-start
    authLinkFromHash();                 // an invite or password link?
    syncArtistFooter();
    trackVisit();
    showSite();                         // the cached catalogue, at once
    loadCatalogue().then(showSite);     // then the database's
    resumePayment();                    // back from Paystack?
    return;
    //online-end
    seedDemo();
    showSite();
}

start();
