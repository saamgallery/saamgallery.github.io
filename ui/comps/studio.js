/* ---- studio — where an artist keeps their details and works ----

   Production (`make prd`): an artist signs in with email and password
   (Supabase Auth; there is no sign-up: the gallery approves an
   application in /admin, which emails the artist an invite), the
   `studio` edge function says which artist the login belongs to, and
   they can change only that artist. The invite and "Forgot password?"
   links open the studio on a "choose a password" form; a signed-in
   artist can change their password under Account.

   Staging and dev (STAGING): no sign-in. A picker of every artist,
   clearly marked as staging-only, lets anyone testing work as any of
   them; online, the `studio` function accepts that only for staging
   rows (env 0). Everything past the picker or sign-in asks only for
   `studio.artistId`. */

function studioPicker(state) {
    var rows = loadLocal("artists").map(function (a) {
        return '<div class="list__row studio__pick">' +
                   '<p class="list__title">' + esc(a.name) + '</p>' +
                   '<p class="list__meta">' + esc(a.medium) + ' &middot; ' + esc(a.based) + '</p>' +
                   '<p class="list__price">' + worksOf(a.id, true).length + ' works</p>' +
                   '<div class="list__actions">' +
                       '<span class="btn btn--ghost" onclick="enterStudio(' + a.id + ')">Open studio</span>' +
                   '</div>' +
               '</div>';
    }).join("");

    return '<section class="artist__head">' +
               '<span class="back" onclick="goHome()">' + backArrow() + 'Gallery</span>' +
               '<div class="studio__staging">' +
                   '<p class="studio__staging-tag">Staging only</p>' +
                   '<p>This list lets you test the studio as any artist, without signing in. ' +
                   'It does not exist on the live site: there, each artist signs in and can ' +
                   'change only their own profile and works.</p>' +
               '</div>' +
               '<h1 class="artist__name studio__title">Studio</h1>' +
               '<p class="artist__medium">Choose an artist to work as.</p>' +
               (state.notice ? '<p class="studio__notice">' + esc(state.notice) + '</p>' : '') +
           '</section>' +
           '<section class="list"><div class="list__table">' + rows + '</div></section>';
}

/* One labelled field. `attrs` carries type/required/step etc. */
function studioField(label, name, value, attrs) {
    return '<label class="studio__field"><span class="eyebrow">' + label + '</span>' +
               '<input name="' + name + '" value="' + esc(value) + '" ' + (attrs || "") + '>' +
           '</label>';
}

function studioArea(label, name, value, rows) {
    return '<label class="studio__field"><span class="eyebrow">' + label + '</span>' +
               '<textarea name="' + name + '" rows="' + rows + '" required>' + esc(value) + '</textarea>' +
           '</label>';
}

function studioDetails(a, saved) {
    return '<form class="form" onsubmit="saveArtist(event)">' +
               '<div class="form__pair">' +
                   studioField("Name", "name", a.name, "required") +
                   studioField("Instagram", "instagram", a.instagram, 'required placeholder="@handle"') +
               '</div>' +
               '<div class="form__pair">' +
                   studioField("Medium", "medium", a.medium, "required") +
                   studioField("Based in (city)", "based", a.based, 'required oninput="showPickupCity(this.value)"') +
               '</div>' +
               studioArea("One line, for the home page", "short", a.short, 2) +
               studioArea("Biography", "bio", a.bio, 5) +
               studioDelivery(a) +
               (studio.deliveryError ? '<p class="studio__error">' + esc(studio.deliveryError) + '</p>' : '') +
               '<div class="studio__actions">' +
                   '<button class="btn btn--solid" type="submit">Save details</button>' +
                   (saved ? '<span class="accent">Saved.</span>' : '') +
               '</div>' +
           '</form>';
}

/* How buyers can get their work: by courier, by collecting it, or
   either (the buyer chooses at checkout). Each has a price for the
   artist's whole share of an order, 0 for free; it is paid to the artist
   in full, with no commission. At least one must stay ticked. */
function studioDelivery(a) {
    var options = deliveryOptions(a);
    function offered(method) { return options.some(function (o) { return o.method === method; }); }
    function option(method, label, priceLabel, hint) {
        var on = offered(method);
        var price = a[method + "_price"];
        return '<div class="studio__offer">' +
                   '<label class="studio__check">' +
                       '<input type="checkbox" name="' + method + '" onchange="toggleOffer(this)"' + (on ? " checked" : "") + '> ' +
                       label +
                   '</label>' +
                   '<fieldset' + (on ? "" : " disabled") + '>' +
                       studioField(priceLabel, method + "_price", price == null ? 0 : price,
                           'required type="number" min="0" max="' + MAX_DELIVERY + '" step="1"') +
                       '<span class="studio__hint">' + hint + '</span>' +
                   '</fieldset>' +
               '</div>';
    }
    return '<div class="studio__delivery">' +
               '<p class="eyebrow">Delivery</p>' +
               '<p class="studio__hint">How buyers can get their work. Offer both and the buyer chooses at ' +
               'checkout. A price is charged once per order, however many of your works it holds, and is ' +
               'paid to you in full, with no commission. Enter 0 to include it in your prices.</p>' +
               option("courier", "Courier delivery", "Courier price (rands)",
                   "You pack and send the work, insured, within 7 working days, and email the buyer the tracking details.") +
               option("pickup", 'Self pickup in <span class="studio__pickup-city">' + pickupCity(a.based) + '</span>',
                   "Pickup price (rands)",
                   "Buyers see that they collect from you in the city under Based in, above. " +
                   "You email them within 2 working days to arrange a time and place.") +
           '</div>';
}

/* Self pickup happens where the artist is based. */
function pickupCity(based) { return based ? esc(based) : "your city"; }

/* The pickup label follows Based in as it is typed (the template only
   sees the saved value). */
function showPickupCity(value) {
    var el = document.querySelector(".studio__pickup-city");
    if (el) el.textContent = value.trim() || "your city";
}

/* The most a delivery option may cost, in rands (the `studio` function
   holds the same). */
var MAX_DELIVERY = 20000;

/* The photograph: the current one (if any), a picker for a new one,
   and a way to take it down. It is sent after the work's fields save. */
function studioImageField(work) {
    var src = imageUrl(work);
    return '<div class="studio__field studio__image">' +
               '<span class="eyebrow">Photograph</span>' +
               (src ? '<img class="studio__image-current" src="' + esc(src) + '" alt="">' : '') +
               '<input type="file" name="image" accept="image/jpeg,image/png">' +
               '<span class="studio__hint">A high-quality JPEG or PNG, more than ' + IMAGE_WIDTH + ' pixels wide. ' +
                   'To discourage copying, it is resized to ' + IMAGE_WIDTH + ' pixels wide.</span>' +
               (src ? '<label class="studio__check"><input type="checkbox" name="remove_image"> Remove the photograph</label>' : '') +
           '</div>';
}

/* The artist terms' listing rules, mirrored in the `studio` function: the
   lowest price a work may be listed at, and the nudity review fee. */
var MIN_PRICE = 200;
var REVIEW_FEE = 50;

/* Every photograph is stored this many pixels wide, to discourage
   copying, so an upload must be wider than this (`work-image` stores
   and checks the same). */
var IMAGE_WIDTH = 400;

/* The review state a saved work takes (as _shared/artist.ts does it
   online): marked as nudity → held for the panel unless already
   approved; not marked → public, unless the panel turned it down. */
function nextReview(nudity, current) {
    if (nudity) return current === "approved" ? "approved" : "pending";
    return current === "rejected" ? "rejected" : "none";
}

/* The add/edit form for a work; a blank `work` means a new one. */
function studioWorkForm(work) {
    var isNew = !work.id;
    return '<form class="form studio__work-form fade" data-key="work-' + (work.id || "new") + '" onsubmit="saveWork(event)">' +
               '<p class="eyebrow">' + (isNew ? "New work" : "Editing") + '</p>' +
               studioField("Title", "title", work.title, "required") +
               '<div class="form__pair">' +
                   studioField("Medium", "medium", work.medium, "required") +
                   studioField("Size", "size", work.size, 'required placeholder="90 × 70 cm"') +
               '</div>' +
               studioField("Year", "year", work.year, 'required inputmode="numeric"') +
               studioOffers(work) +
               '<div class="studio__field">' +
                   '<label class="studio__check">' +
                       '<input type="checkbox" name="nudity"' + (work.nudity ? " checked" : "") + '> ' +
                       'Contains nudity: send to the review panel' +
                   '</label>' +
                   '<span class="studio__hint">An independent panel reviews the work before it is shown, ' +
                   'for R' + REVIEW_FEE + ' per work. A new photograph is reviewed again. Not marking nudity ' +
                   'may lead to penalties or removal; see the <a href="artist-terms" target="_blank">artist terms</a>.</span>' +
               '</div>' +
               studioImageField(work) +
               // while a work form is open, its errors show here, by the button
               (studio.error ? '<p class="studio__error">' + esc(studio.error) + '</p>' : '') +
               '<div class="studio__actions">' +
                   '<button class="btn btn--solid" type="submit"' + (studio.busy ? " disabled" : "") + '>' +
                       (studio.busy ? "Saving&hellip;" : isNew ? "Add work" : "Save work") + '</button>' +
                   '<span class="btn btn--ghost" onclick="cancelWork()">Cancel</span>' +
               '</div>' +
           '</form>';
}

/* What the work sells: the original (one; marked sold once it has
   gone) and prints (a price and how many are left). Each checkbox shows
   or hides its fields; a hidden (disabled) fieldset isn't validated. */
function studioOffers(work) {
    var original = sellsOriginal(work), prints = sellsPrints(work);
    var priceAttrs = 'required type="number" min="' + MIN_PRICE + '" step="1"';
    return '<div class="studio__offer">' +
               '<p class="studio__hint">Prices include packing. Delivery is charged as you set it under ' +
               'Delivery, above.</p>' +
               '<label class="studio__check">' +
                   '<input type="checkbox" name="sell_original" onchange="toggleOffer(this)"' + (original ? " checked" : "") + '> ' +
                   'Selling the original' +
               '</label>' +
               '<fieldset' + (original ? "" : " disabled") + '>' +
                   studioField("Price of the original (rands, at least R" + MIN_PRICE + ")", "price",
                       work.price || "", priceAttrs) +
                   '<label class="studio__check">' +
                       '<input type="checkbox" name="original_sold"' + (work.id && !work.available ? " checked" : "") + '> ' +
                       'The original has been sold' +
                   '</label>' +
               '</fieldset>' +
           '</div>' +
           '<div class="studio__offer">' +
               '<label class="studio__check">' +
                   '<input type="checkbox" name="sell_prints" onchange="toggleOffer(this)"' + (prints ? " checked" : "") + '> ' +
                   'Selling prints' +
               '</label>' +
               '<fieldset' + (prints ? "" : " disabled") + '>' +
                   '<div class="form__pair">' +
                       studioField("Price of a print (rands, at least R" + MIN_PRICE + ")", "print_price",
                           work.print_price || "", priceAttrs) +
                       studioField("Prints available", "prints_available",
                           work.prints_available == null ? "" : work.prints_available,
                           'required type="number" min="0" step="1"') +
                   '</div>' +
                   '<span class="studio__hint">How many prints you can still sell. It goes down as prints sell; ' +
                   'at 0 the work shows as sold out.</span>' +
               '</fieldset>' +
           '</div>';
}

function toggleOffer(box) {
    box.closest(".studio__offer").querySelector("fieldset").disabled = !box.checked;
}

/* ---- Payouts: the artist's bank account ----
   Stored privately. Online, saving it also sets up the artist's Paystack
   subaccount, so each sale's share (less the commission) is paid to them
   by Paystack directly. Once saved it is only ever shown masked: bank,
   account type, holder and the last four digits. Online the bank list is
   Paystack's (`studio.banks`, with each bank's code); offline it is this. */

var BANKS = [
    "Absa", "African Bank", "Bidvest Bank", "Capitec Bank", "Discovery Bank",
    "First National Bank (FNB)", "Investec", "Nedbank", "Old Mutual", "Standard Bank",
    "TymeBank", "Other"
];

var ACCOUNT_TYPES = { cheque: "Cheque / current", savings: "Savings", business: "Business" };

/* options: [[value, label], …], shown in that order. */
function studioSelect(label, name, options, value) {
    return '<label class="studio__field"><span class="eyebrow">' + label + '</span>' +
               '<select name="' + name + '" required>' +
                   '<option value="">Choose&hellip;</option>' +
                   options.map(function (o) {
                       return '<option value="' + esc(o[0]) + '"' + (o[0] === value ? " selected" : "") + '>' +
                                  esc(o[1]) + '</option>';
                   }).join("") +
               '</select>' +
           '</label>';
}

function studioPayout(state) {
    var bank = state.bank;
    var intro = '<p class="eyebrow">Payouts</p>' +
                '<p class="studio__hint">The account your share of each sale is paid into, after SAAM&rsquo;s ' +
                '10% commission and Paystack&rsquo;s fee. Your works can only be bought once it is set up. ' +
                'Only SAAM&rsquo;s systems can read it, and it is never shown in full again.</p>';

    if (bank && !state.bankEditing) {
        return '<div class="studio__payout">' + intro +
                   '<p class="studio__payout-saved">' + esc(bank.bank) + ' &middot; ' +
                       esc(ACCOUNT_TYPES[bank.account_type] || bank.account_type) +
                       ' account ending ' + esc(bank.account_last4) + '<br>' + esc(bank.account_holder) + '</p>' +
                   payoutStatus(bank) +
                   '<div class="studio__actions">' +
                       '<span class="btn btn--ghost" onclick="studio.bankEditing = true">Change bank details</span>' +
                       (state.bankSaved ? '<span class="accent">Saved.</span>' : '') +
                   '</div>' +
               '</div>';
    }

    // option values are Paystack's codes online, the names offline
    var banks = state.banks
        ? state.banks.map(function (b) { return [b.code, b.name]; })
        : BANKS.map(function (name) { return [name, name]; });
    var types = Object.keys(ACCOUNT_TYPES).map(function (k) { return [k, ACCOUNT_TYPES[k]]; });
    return '<div class="studio__payout">' + intro +
               '<form class="form" onsubmit="saveBank(event)" autocomplete="off">' +
                   studioField("Account holder", "account_holder", bank ? bank.account_holder : "", "required") +
                   studioSelect("Bank", "bank", banks, bank ? (state.banks ? bank.bank_code : bank.bank) : "") +
                   '<div class="form__pair">' +
                       studioField("Account number", "account_number", "",
                           'required inputmode="numeric" pattern="[0-9 \\-]{6,20}"' +
                           (bank ? ' placeholder="ending ' + esc(bank.account_last4) + '"' : '')) +
                       studioSelect("Account type", "account_type", types, bank ? bank.account_type : "") +
                   '</div>' +
                   '<p class="studio__hint">For your protection, the gallery is emailed whenever these details change.</p>' +
                   (state.bankError ? '<p class="studio__error">' + esc(state.bankError) + '</p>' : '') +
                   '<div class="studio__actions">' +
                       '<button class="btn btn--solid" type="submit"' + (state.bankBusy ? " disabled" : "") + '>' +
                           (state.bankBusy ? "Saving&hellip;" : "Save bank details") + '</button>' +
                       (bank ? '<span class="btn btn--ghost" onclick="studio.bankEditing = false; studio.bankError = \'\'">Cancel</span>' : '') +
                   '</div>' +
               '</form>' +
           '</div>';
}

/* Whether Paystack pays this account out automatically. */
function payoutStatus(bank) {
    if (bank.connected === undefined) return "";          // offline: nothing to connect
    if (!bank.connected) {
        return '<p class="studio__hint">Not yet connected for automatic payouts' +
               (bank.message === "payments not live" ? ': that happens when card payments go live, soon.'
                : bank.message === "no bank code" ? '. Choose your bank again under Change bank details to connect it.'
                : bank.message ? '. Paystack said: &ldquo;' + esc(bank.message) + '&rdquo;. Check the bank and account number.'
                : '.') + ' Your works can be bought once it is.</p>';
    }
    return '<p class="studio__hint">Connected: Paystack pays your share of each sale into this account' +
           (bank.verified ? ', and has verified it' + (bank.paystack_name ? ' in the name of ' + esc(bank.paystack_name) : '') : '') +
           '.</p>';
}

/* The nudity review's state, where it keeps a work off the wall. */
function reviewLabel(work) {
    return work.review === "pending" ? ' &middot; <span class="accent">Awaiting review</span>'
         : work.review === "rejected" ? ' &middot; <span class="form__error">Not approved</span>'
         : "";
}

function studioWorkRow(work, state) {
    if (state.editing === work.id) return studioWorkForm(state.draft || work);

    var actions = state.deleting === work.id
        ? '<span class="list__meta">Delete this work?</span>' +
          '<span class="btn btn--solid" onclick="deleteWork(' + work.id + ')">Delete</span>' +
          '<span class="btn btn--ghost" onclick="studio.deleting = null">Keep</span>'
        : '<span class="btn btn--ghost" onclick="editWork(' + work.id + ')">Edit</span>' +
          '<span class="btn btn--ghost" onclick="studio.deleting = ' + work.id + '">Delete</span>';

    return '<div class="list__row">' +
               '<p class="list__title">' + esc(work.title) + '</p>' +
               '<p class="list__meta">' + workMeta(work) + '</p>' +
               '<p class="list__price">' + priceLabel(work) + reviewLabel(work) + '</p>' +
               '<div class="list__actions">' + actions + '</div>' +
           '</div>';
}

function studioSignIn(state) {
    var notice = state.notice ? '<p class="studio__notice">' + esc(state.notice) + '</p>' : '';
    var error = state.error ? '<p class="studio__error">' + esc(state.error) + '</p>' : '';
    if (state.forgot) {
        return '<section class="artist__head studio__signin">' +
                   '<span class="back" onclick="studio.forgot = false; studio.error = \'\'">' + backArrow() + 'Sign in</span>' +
                   '<h1 class="artist__name studio__title">Forgot password</h1>' +
                   '<p class="artist__medium">Enter your studio email and we&rsquo;ll send a link to choose a new password.</p>' +
                   '<form class="form studio__signin-form" onsubmit="sendPasswordReset(event)">' +
                       studioField("Email", "email", "", 'required type="email" autocomplete="username"') +
                       error +
                       '<div class="studio__actions">' +
                           '<button class="btn btn--solid" type="submit"' + (state.busy ? " disabled" : "") + '>' +
                               (state.busy ? "Sending&hellip;" : "Send the link") + '</button>' +
                       '</div>' +
                   '</form>' +
               '</section>';
    }
    return '<section class="artist__head studio__signin">' +
               '<span class="back" onclick="goHome()">' + backArrow() + 'Gallery</span>' +
               '<h1 class="artist__name studio__title">Studio</h1>' +
               '<p class="artist__medium">Sign in with your email and the password you chose.</p>' +
               notice +
               '<form class="form studio__signin-form" onsubmit="signIn(event)">' +
                   studioField("Email", "email", "", 'required type="email" autocomplete="username"') +
                   studioField("Password", "password", "", 'required type="password" autocomplete="current-password"') +
                   error +
                   '<div class="studio__actions">' +
                       '<button class="btn btn--solid" type="submit"' + (state.busy ? " disabled" : "") + '>' +
                           (state.busy ? "Signing in&hellip;" : "Sign in") + '</button>' +
                       '<span class="studio__link" onclick="studio.forgot = true; studio.error = \'\'; studio.notice = \'\'">Forgot password?</span>' +
                   '</div>' +
               '</form>' +
           '</section>';
}

/* The shortest password the studio accepts (set the same, or lower, in
   Supabase: Authentication → Providers → Email → Minimum password length). */
var MIN_PASSWORD = 10;

/* Choosing a password: after the gallery's invite (`invite`) or a
   "Forgot password?" link (`recovery`). */
function studioSetPassword(state) {
    var invite = state.passwordMode === "invite";
    return '<section class="artist__head studio__signin">' +
               '<h1 class="artist__name studio__title">' + (invite ? "Welcome to SAAM" : "New password") + '</h1>' +
               '<p class="artist__medium">' + (invite
                   ? "Choose a password for your studio. You&rsquo;ll sign in with it and your email."
                   : "Choose a new password for your studio.") + '</p>' +
               '<form class="form studio__signin-form" onsubmit="setPassword(event)">' +
                   studioPasswordFields() +
                   (invite ? studioTermsCheck() : '') +
                   (state.error ? '<p class="studio__error">' + esc(state.error) + '</p>' : '') +
                   '<div class="studio__actions">' +
                       '<button class="btn btn--solid" type="submit"' + (state.busy ? " disabled" : "") + '>' +
                           (state.busy ? "Saving&hellip;" : "Save password") + '</button>' +
                   '</div>' +
               '</form>' +
           '</section>';
}

/* "I accept the artist terms", with a link that opens them in a new tab
   (so the form, and what's typed in it, stays put). */
function studioTermsCheck() {
    return '<div class="studio__field">' +
               '<label class="studio__check studio__terms-check">' +
                   '<input type="checkbox" name="accept_terms" required> ' +
                   '<span>I have read and accept the <a href="artist-terms" target="_blank" rel="noopener">artist terms</a>, ' +
                   'including the delivery deadlines and refunds.</span>' +
               '</label>' +
           '</div>';
}

/* Before the studio opens: accept the artist terms. Shown when the artist
   has never accepted them (they were invited before the terms existed, or
   came in through "Forgot password?"), or when the terms have changed. */
function studioTermsGate(a, state) {
    var changed = state.termsAccepted && state.termsAccepted.previous;
    return '<section class="artist__head studio__signin">' +
               '<span class="back" onclick="leaveStudio()">' +
                   (STAGING ? backArrow() + "Switch artist" : "Sign out") + '</span>' +
               '<p class="eyebrow studio__eyebrow">Studio &middot; ' + esc(a.name) + '</p>' +
               '<h1 class="artist__name studio__title">' + (changed ? "The artist terms have changed" : "Artist terms") + '</h1>' +
               '<p class="artist__medium">' + (changed
                   ? "Please read the new version of the artist terms and accept it to keep using your studio."
                   : "Before you use your studio, please read the artist terms and accept them. They set out how " +
                     "you list and sell your work, when a sold work must be delivered, and how refunds work.") + '</p>' +
               '<form class="form studio__signin-form" onsubmit="acceptTerms(event)">' +
                   '<p class="studio__hint"><a class="underlined" href="artist-terms" target="_blank" rel="noopener">' +
                       'Read the artist terms</a> (updated ' + esc(ARTIST_TERMS_UPDATED) + ')</p>' +
                   studioTermsCheck() +
                   (state.termsError ? '<p class="studio__error">' + esc(state.termsError) + '</p>' : '') +
                   '<div class="studio__actions">' +
                       '<button class="btn btn--solid" type="submit"' + (state.termsBusy ? " disabled" : "") + '>' +
                           (state.termsBusy ? "Saving&hellip;" : "Accept and continue") + '</button>' +
                   '</div>' +
               '</form>' +
           '</section>';
}

function studioPasswordFields() {
    return studioField("New password (at least " + MIN_PASSWORD + " characters)", "password", "",
               'required type="password" autocomplete="new-password" minlength="' + MIN_PASSWORD + '"') +
           studioField("New password again", "confirm", "", 'required type="password" autocomplete="new-password"');
}

/* A signed-in artist's own login: change the password. Production only —
   the staging studio has no login. */
function studioAccount(state) {
    if (STAGING) return "";
    var intro = '<p class="eyebrow">Account</p>';
    if (!state.passwordEditing) {
        return '<div class="studio__payout">' + intro +
                   (state.passwordSaved ? '<p class="studio__notice">Your password is changed.</p>' : '') +
                   '<div class="studio__actions">' +
                       '<span class="btn btn--ghost" onclick="studio.passwordEditing = true; studio.passwordSaved = false; studio.passwordError = \'\'">Change password</span>' +
                   '</div>' +
               '</div>';
    }
    return '<div class="studio__payout">' + intro +
               '<form class="form" onsubmit="changePassword(event)" autocomplete="off">' +
                   studioField("Current password", "current", "", 'required type="password" autocomplete="current-password"') +
                   studioPasswordFields() +
                   (state.passwordError ? '<p class="studio__error">' + esc(state.passwordError) + '</p>' : '') +
                   '<div class="studio__actions">' +
                       '<button class="btn btn--solid" type="submit"' + (state.passwordBusy ? " disabled" : "") + '>' +
                           (state.passwordBusy ? "Saving&hellip;" : "Change password") + '</button>' +
                       '<span class="btn btn--ghost" onclick="studio.passwordEditing = false">Cancel</span>' +
                   '</div>' +
               '</form>' +
           '</div>';
}

function studioTemplate(state) {
    if (!state.visible) return "";
    if (state.passwordMode) return '<div class="fade" data-key="password">' + studioSetPassword(state) + '</div>';
    if (!state.artistId) {
        return '<div class="fade" data-key="signin">' + (STAGING ? studioPicker(state) : studioSignIn(state)) + '</div>';
    }

    var a = loadLocal("artists").filter(function (row) { return row.id === state.artistId; })[0];
    if (!a) return "";
    if (state.termsAccepted && state.termsAccepted.ok === false) {
        return '<div class="fade" data-key="terms-' + a.id + '">' + studioTermsGate(a, state) + '</div>';
    }
    var works = worksOf(a.id, true);

    return '<div class="fade studio" data-key="studio-' + a.id + '">' +
               '<section class="artist__head">' +
                   '<span class="back" onclick="leaveStudio()">' +
                       (STAGING ? backArrow() + "Switch artist" : "Sign out") + '</span>' +
                   (state.error && !state.editing ? '<p class="studio__error">' + esc(state.error) + '</p>' : '') +
                   (state.notice ? '<p class="studio__notice">' + esc(state.notice) + '</p>' : '') +
                   '<div class="artist__head-grid">' +
                       '<div>' +
                           '<p class="eyebrow studio__eyebrow">Studio</p>' +
                           '<h1 class="artist__name">' + esc(a.name) + '</h1>' +
                           '<p class="artist__medium">' + works.length + ' works &middot; ' +
                               '<a class="underlined" href="' + esc(artistPath(a.id)) + '" ' +
                                  'onclick="return follow(event, function () { openArtist(' + a.id + '); })">View public page</a></p>' +
                       '</div>' +
                       '<div>' +
                           studioDetails(a, state.saved) +
                           studioPayout(state) +
                           studioAccount(state) +
                       '</div>' +
                   '</div>' +
               '</section>' +

               '<section class="list">' +
                   '<div class="studio__list-head">' +
                       '<p class="eyebrow">Works</p>' +
                       (state.editing === "new" ? "" :
                           '<span class="btn btn--solid" onclick="newWork()">Add a work</span>') +
                   '</div>' +
                   (state.editing === "new" ? studioWorkForm(state.draft || { available: true, sell_original: true }) : "") +
                   '<div class="list__table">' +
                       (works.length
                           ? works.map(function (w) { return studioWorkRow(w, state); }).join("")
                           : '<p class="cart__empty studio__empty">No works yet.</p>') +
                   '</div>' +
               '</section>' +
           '</div>';
}

var studio = mount(
    document.getElementById("studio"),
    { visible: false, artistId: null, editing: null, draft: null, deleting: null, saved: false, error: "", busy: false, deliveryError: "",
      bank: null, bankEditing: false, bankSaved: false, bankError: "", bankBusy: false, banks: null,
      notice: "", forgot: false, passwordMode: null,
      termsAccepted: null, termsBusy: false, termsError: "",
      passwordEditing: false, passwordSaved: false, passwordError: "", passwordBusy: false },
    studioTemplate
);

/* ---- Signing in (online) ----
   Supabase Auth over plain fetch: the password grant gives an access
   token (an hour) and a refresh token, kept in localStorage under
   `studio_auth` so a reload stays signed in. */

//online-start
function loadAuth() {
    try { return JSON.parse(localStorage.getItem("studio_auth")); } catch (e) { return null; }
}

function storeAuth(auth) {
    try {
        if (auth) localStorage.setItem("studio_auth", JSON.stringify(auth));
        else localStorage.removeItem("studio_auth");
    } catch (e) { /* blocked → signed in for this page only */ }
    syncArtistFooter();
}

function authRequest(grant, body) {
    return fetch(SUPABASE_URL + "/auth/v1/token?grant_type=" + grant, {
        method: "POST",
        headers: { "apikey": SUPABASE_KEY, "Content-Type": "application/json" },
        body: JSON.stringify(body)
    }).then(function (res) {
        return res.json().then(function (data) {
            if (!res.ok) throw { status: res.status, body: data };
            var auth = {
                access_token: data.access_token,
                refresh_token: data.refresh_token,
                expires_at: Date.now() + data.expires_in * 1000
            };
            storeAuth(auth);
            return auth;
        });
    });
}

/* A usable access token, refreshed when it is within a minute of expiry. */
function accessToken() {
    var auth = loadAuth();
    if (!auth) return Promise.reject({ status: 401 });
    if (auth.expires_at - 60000 > Date.now()) return Promise.resolve(auth.access_token);
    return authRequest("refresh_token", { refresh_token: auth.refresh_token })
        .then(function (fresh) { return fresh.access_token; });
}

/* Where the invite and reset emails send the artist back to. */
function studioLinkTarget() {
    return new URL("studio", document.baseURI).href;
}

/* An invite or reset link brings the artist here with a session in the
   address's #fragment (type=invite or type=recovery), or an error if
   the link has expired. Called once at start, before any route. */
function authLinkFromHash() {
    if (location.hash.length < 2) return;
    var p = {};
    location.hash.slice(1).split("&").forEach(function (kv) {
        var i = kv.indexOf("=");
        if (i > 0) p[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, " "));
    });
    if (!p.access_token && !p.error) return false;
    // tokens out of the address bar, and on to the studio (a link that
    // fell back to the Site URL lands on the home page)
    history.replaceState(null, "", ROUTING ? BASE + "studio" : location.pathname + location.search);
    if (p.error) {
        studio.error = p.error_code === "otp_expired"
            ? "That link has expired or was already used. Use Forgot password? for a new one."
            : "That link didn't work. Use Forgot password? for a new one.";
        return true;
    }
    storeAuth({
        access_token: p.access_token, refresh_token: p.refresh_token,
        expires_at: Date.now() + Number(p.expires_in || 3600) * 1000
    });
    studio.passwordMode = p.type === "invite" ? "invite" : "recovery";
    return true;
}

/* Set the signed-in user's password (Supabase Auth: PUT /user). */
function updatePassword(password) {
    return accessToken().then(function (token) {
        return fetch(SUPABASE_URL + "/auth/v1/user", {
            method: "PUT",
            headers: { "apikey": SUPABASE_KEY, "Authorization": "Bearer " + token, "Content-Type": "application/json" },
            body: JSON.stringify({ password: password })
        });
    }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
            if (!res.ok) throw { status: res.status, body: data };
            return data;
        });
    });
}

/* Record the acceptance from the invite form, as the login just made —
   on staging too, where studioCall would otherwise name a picked artist. */
function recordTermsWithLogin() {
    return accessToken().then(function (token) {
        return callFunction("studio", { action: "accept_terms", env: DB_ENV, version: ARTIST_TERMS_VERSION }, token);
    });
}

/* The email the stored session belongs to, from its access token. */
function sessionEmail() {
    var auth = loadAuth();
    try {
        var part = auth.access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
        return JSON.parse(atob(part)).email || "";
    } catch (e) { return ""; }
}

/* Send a work's photograph to the work-image function, which scales it
   down again and stores it; no file means remove it. The browser first
   brings it to 2400px so a phone photo isn't 10 MB on the wire. */
function workImageCall(workId, file) {
    var prepared = file ? shrinkImage(file, 1200, 0.9) : Promise.resolve(null);
    return Promise.all([prepared, STAGING ? null : accessToken()]).then(function (got) {
        var form = new FormData();
        form.append("work_id", workId);
        form.append("env", DB_ENV);
        if (STAGING) form.append("artist_id", studio.artistId);
        if (got[0]) form.append("file", got[0], "image.jpg");
        else form.append("remove", "1");
        return fetch(SUPABASE_URL + "/functions/v1/work-image", {
            method: "POST",
            headers: { "apikey": SUPABASE_KEY, "Authorization": "Bearer " + (got[1] || SUPABASE_KEY) },
            body: form
        });
    }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
            if (!res.ok) throw { status: res.status, body: data };
            return data;
        });
    });
}

/* Call the studio function as the signed-in artist — or, on staging,
   as the picked artist, with no login (the function allows that for
   staging rows only). */
function studioCall(action, fields) {
    if (STAGING) {
        return callFunction("studio",
            Object.assign({ action: action, env: DB_ENV, artist_id: studio.artistId }, fields));
    }
    return accessToken().then(function (token) {
        return callFunction("studio", Object.assign({ action: action, env: DB_ENV }, fields), token);
    });
}
//online-end

/* Turn a failed call into words; a lost session goes back to sign-in. */
function studioFailed(err) {
    studio.busy = false;
    var status = err && err.status;
    if (status === 401 || status === 400 && err.body && err.body.error_code) {
        storeAuth(null); //online
        leaveStudio();
        studio.error = "Your session has ended. Please sign in again.";
        return;
    }
    if (status === 403 && err.body && err.body.error === "terms") {
        studio.termsAccepted = { ok: false, previous: studio.termsAccepted && studio.termsAccepted.previous };
        return;
    }
    studio.error = status === 403 ? "This login is not linked to an artist yet. Ask the gallery to link it."
                 : status === 429 ? "Too many changes at once. Wait a minute and try again."
                 : status === 422 ? "That photograph is too small. Use a high-quality one more than " +
                                    IMAGE_WIDTH + " pixels wide."
                 : status === 415 || status === 413 ? "That photograph could not be used. Try a JPEG or PNG."
                 : "That did not save. Check your connection and try again.";
}

/* Opening the studio online: if a login is stored, find its artist. */
function resumeStudio() {
    //online-start
    if (STAGING || studio.artistId || studio.passwordMode || !loadAuth()) return;
    studio.busy = true;
    studioCall("me", {}).then(function (data) {
        studio.busy = false;
        putLocal("artists", data.artist);
        enterStudio(data.artist.id);
    }).catch(studioFailed);
    //online-end
}

function signIn(event) {
    event.preventDefault();
    //online-start
    var v = formValues(event.target, ["email", "password"]);
    studio.error = "";
    studio.busy = true;
    authRequest("password", { email: v.email, password: event.target.elements.password.value })
        .then(function () { return studioCall("me", {}); })
        .then(function (data) {
            studio.busy = false;
            putLocal("artists", data.artist);
            enterStudio(data.artist.id);
        })
        .catch(function (err) {
            if (err && err.status === 400 && err.body && err.body.error_code === "invalid_credentials") {
                studio.busy = false;
                studio.error = "That email and password do not match.";
                return;
            }
            studioFailed(err);
        });
    //online-end
}

/* ---- Passwords ---- */

function newPasswordProblem(form) {
    var pw = form.elements.password.value;
    if (pw.length < MIN_PASSWORD) return "Use at least " + MIN_PASSWORD + " characters.";
    if (pw !== form.elements.confirm.value) return "The two new passwords are not the same.";
    return "";
}

function passwordFailed(err) {
    var code = err && err.body && (err.body.error_code || err.body.code);
    return code === "same_password" ? "That is your current password. Choose a different one."
         : code === "weak_password" ? "That password is too easy to guess. Choose a longer one."
         : err && err.status === 401 ? "Your session has ended. Use Forgot password? for a new link."
         : err && err.status === 429 ? "Too many tries. Wait a minute and try again."
         : "That didn't save. Check your connection and try again.";
}

/* After an invite or reset link: save the chosen password, then in. */
function setPassword(event) {
    event.preventDefault();
    var problem = newPasswordProblem(event.target);
    if (problem) { studio.error = problem; return; }
    //online-start
    studio.error = "";
    studio.busy = true;
    var invite = studio.passwordMode === "invite";
    if (invite && !event.target.elements.accept_terms.checked) {
        studio.busy = false;
        studio.error = "Please accept the artist terms to continue.";
        return;
    }
    updatePassword(event.target.elements.password.value).then(function () {
        // the invite's acceptance; if it doesn't save, the studio asks again
        return invite ? recordTermsWithLogin().catch(function () {}) : null;
    }).then(function () {
        studio.busy = false;
        studio.passwordMode = null;
        studio.notice = invite ? "Your password is saved. Welcome to your studio." : "Your password is saved.";
        resumeStudio();
    }).catch(function (err) {
        studio.busy = false;
        studio.error = passwordFailed(err);
    });
    //online-end
}

/* "Forgot password?": Supabase emails a link back to the studio. It
   answers the same whether or not the email has an account. */
function sendPasswordReset(event) {
    event.preventDefault();
    //online-start
    var email = formValues(event.target, ["email"]).email;
    studio.error = "";
    studio.busy = true;
    fetch(SUPABASE_URL + "/auth/v1/recover?redirect_to=" + encodeURIComponent(studioLinkTarget()), {
        method: "POST",
        headers: { "apikey": SUPABASE_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ email: email })
    }).then(function (res) {
        studio.busy = false;
        if (res.status === 429) {
            studio.error = "A link was sent very recently. Wait a minute, then try again.";
            return;
        }
        if (!res.ok) throw res;
        studio.forgot = false;
        studio.notice = "If " + email + " has a studio, a link to choose a new password is on its way. " +
                        "It works once, and only for a short while.";
    }).catch(function () {
        studio.busy = false;
        studio.error = "That didn't send. Check your connection and try again.";
    });
    //online-end
}

/* Account: change the password, after checking the current one. */
function changePassword(event) {
    event.preventDefault();
    var form = event.target;
    var problem = newPasswordProblem(form);
    if (problem) { studio.passwordError = problem; return; }
    //online-start
    studio.passwordError = "";
    studio.passwordBusy = true;
    authRequest("password", { email: sessionEmail(), password: form.elements.current.value })
        .catch(function (err) {
            if (err && err.status === 400) throw { current: true };
            throw err;
        })
        .then(function () { return updatePassword(form.elements.password.value); })
        .then(function () {
            studio.passwordBusy = false;
            studio.passwordEditing = false;
            studio.passwordSaved = true;
        })
        .catch(function (err) {
            studio.passwordBusy = false;
            studio.passwordError = err && err.current ? "Your current password isn't right."
                                                      : passwordFailed(err);
        });
    //online-end
}

/* ---- Handlers ---- */

function enterStudio(id) {
    studio.artistId = id;
    studio.editing = null;
    studio.deleting = null;
    studio.saved = false;
    studio.error = "";
    resetBank();
    loadBank();
    loadTerms();
    syncArtistFooter();
    window.scrollTo({ top: 0 });
}

/* ---- Artist terms ----
   termsAccepted: null while unknown, else { ok, previous } — ok: the
   artist has accepted ARTIST_TERMS_VERSION; previous: they accepted an
   older version (so the gate says the terms have changed). */

function loadTerms() {
    studio.termsAccepted = null;
    studio.termsError = "";
    studio.termsBusy = false;
    //online-start
    studioCall("terms", {}).then(function (data) {
        studio.termsAccepted = { ok: data.version === ARTIST_TERMS_VERSION, previous: !!data.version };
    }).catch(function () { /* the server refuses changes until accepted, and says so */ });
    return;
    //online-end
    var id = studio.artistId;
    var mine = loadLocal("terms_acceptances").filter(function (r) { return r.artist_id === id; });
    var current = mine.some(function (r) { return r.version === ARTIST_TERMS_VERSION; });
    studio.termsAccepted = { ok: current, previous: mine.length > 0 };
}

function acceptTerms(event) {
    event.preventDefault();
    if (!event.target.elements.accept_terms.checked) {
        studio.termsError = "Please tick the box to accept the artist terms.";
        return;
    }
    studio.termsError = "";
    studio.termsBusy = true;
    //online-start
    studioCall("accept_terms", { version: ARTIST_TERMS_VERSION }).then(termsAccepted).catch(function (err) {
        studio.termsBusy = false;
        if (err && err.status === 401) return studioFailed(err);
        studio.termsError = err && err.status === 409
            ? "The artist terms have just been updated. Reload the page to read the new version."
            : "That did not save. Check your connection and try again.";
    });
    return;
    //online-end
    var rows = loadLocal("terms_acceptances");
    saveLocal("terms_acceptances", rows.concat([{
        id: nextLocalId("terms_acceptances"), artist_id: studio.artistId,
        version: ARTIST_TERMS_VERSION, accepted_at: new Date().toISOString()
    }]));
    termsAccepted();
}

function termsAccepted() {
    studio.termsBusy = false;
    studio.termsAccepted = { ok: true, previous: true };
    studio.notice = "Thank you. You have accepted the artist terms.";
    window.scrollTo({ top: 0 });
}

/* Signed in or, on staging and dev, working in a studio. */
function artistSignedIn() {
    if (studio.artistId) return true;
    return !STAGING && !!loadAuth(); //online
    return false;
}

function resetBank() {
    studio.bank = null;
    studio.bankEditing = false;
    studio.bankSaved = false;
    studio.bankError = "";
    studio.bankBusy = false;
}

/* The account as the studio may show it: never the full number. */
function maskBank(row) {
    return row && {
        account_holder: row.account_holder, bank: row.bank, account_type: row.account_type,
        account_last4: String(row.account_number).slice(-4)
    };
}

function loadBank() {
    //online-start
    studioCall("bank", {}).then(function (data) {
        studio.bank = data.bank;
    }).catch(function () { /* the form shows; saving will say what's wrong */ });
    if (!studio.banks) {
        studioCall("banks", {}).then(function (data) {
            if (data.banks && data.banks.length) studio.banks = data.banks;
        }).catch(function () { /* fall back to the plain list */ });
    }
    return;
    //online-end
    var id = studio.artistId;
    studio.bank = maskBank(loadLocal("bank_accounts").filter(function (r) { return r.artist_id === id; })[0]);
}

function saveBank(event) {
    event.preventDefault();
    var v = formValues(event.target, ["account_holder", "bank", "account_number", "account_type"]);
    if (studio.banks) {
        // the select holds Paystack's code; keep its name for display
        v.bank_code = v.bank;
        v.bank = (studio.banks.filter(function (b) { return b.code === v.bank_code; })[0] || {}).name || v.bank;
    }
    v.account_number = v.account_number.replace(/[\s-]/g, "");
    if (!/^[0-9]{6,16}$/.test(v.account_number)) {
        studio.bankError = "An account number is 6 to 16 digits.";
        return;
    }
    studio.bankError = "";
    studio.bankBusy = true;

    //online-start
    studioCall("update_bank", { bank: v }).then(function (data) {
        bankSaved(data.bank);
    }).catch(function (err) {
        studio.bankBusy = false;
        if (err && err.status === 401) return studioFailed(err);
        studio.bankError = err && err.status === 400
            ? "Check the details: every field is needed, and the account number is 6 to 16 digits."
            : err && err.status === 429 ? "Too many changes at once. Wait a minute and try again."
            : "That did not save. Check your connection and try again.";
    });
    return;
    //online-end

    var row = Object.assign({ artist_id: studio.artistId }, v);
    var rows = loadLocal("bank_accounts").filter(function (r) { return r.artist_id !== studio.artistId; });
    saveLocal("bank_accounts", rows.concat([Object.assign({ id: nextLocalId("bank_accounts") }, row)]));
    bankSaved(maskBank(row));
}

function bankSaved(masked) {
    studio.bankBusy = false;
    studio.bankEditing = false;
    studio.bank = masked;
    studio.bankSaved = Date.now();
}

function leaveStudio() {
    //online-start
    var auth = loadAuth();
    if (auth) {
        fetch(SUPABASE_URL + "/auth/v1/logout", {
            method: "POST",
            headers: { "apikey": SUPABASE_KEY, "Authorization": "Bearer " + auth.access_token }
        }).catch(function () {});
        storeAuth(null);
    }
    //online-end
    studio.artistId = null;
    studio.editing = null;
    studio.deleting = null;
    studio.saved = false;
    studio.error = "";
    studio.busy = false;
    studio.notice = "";
    studio.forgot = false;
    studio.passwordMode = null;
    studio.passwordEditing = false;
    studio.passwordSaved = false;
    studio.passwordError = "";
    studio.termsAccepted = null;
    studio.termsError = "";
    studio.termsBusy = false;
    resetBank();
    syncArtistFooter();
}

/* Trimmed text values from a submitted form, by input name. */
function formValues(form, names) {
    var out = {};
    names.forEach(function (name) { out[name] = form.elements[name].value.trim(); });
    return out;
}

function saveArtist(event) {
    event.preventDefault();
    var form = event.target;
    var v = formValues(form, ["name", "instagram", "medium", "based", "short", "bio"]);
    if (v.instagram.charAt(0) !== "@") v.instagram = "@" + v.instagram;
    ["courier", "pickup"].forEach(function (method) {
        v[method] = form.elements[method].checked;
        v[method + "_price"] = Math.max(0, Math.round(Number(form.elements[method + "_price"].value) || 0));
    });
    if (!v.courier && !v.pickup) {
        studio.deliveryError = "Offer at least one way for buyers to get their work: courier or self pickup.";
        return;
    }
    studio.deliveryError = "";
    studio.error = "";

    //online-start
    studioCall("update_artist", { artist: v }).then(function (data) {
        putLocal("artists", data.artist);
        artistSaved();
    }).catch(studioFailed);
    return;
    //online-end

    saveLocal("artists", loadLocal("artists").map(function (a) {
        return a.id === studio.artistId ? Object.assign({}, a, v) : a;
    }));
    artistSaved();
}

function artistSaved() {
    gallery.artists = rosterArtists();
    studio.saved = Date.now();          // a fresh value each save, so it always re-renders
}

function newWork() {
    studio.draft = null;
    studio.deleting = null;
    studio.editing = "new";
}

function editWork(id) {
    studio.error = "";
    studio.draft = null;
    studio.deleting = null;
    studio.editing = id;
}

function cancelWork() {
    studio.error = "";
    studio.draft = null;
    studio.editing = null;
}

function saveWork(event) {
    event.preventDefault();
    var form = event.target;
    var v = formValues(form, ["title", "medium", "size", "year"]);
    function whole(name) { return Math.max(0, Math.round(Number(form.elements[name].value) || 0)); }
    v.sell_original = form.elements.sell_original.checked;
    v.price = whole("price");
    v.available = !form.elements.original_sold.checked;
    v.sell_prints = form.elements.sell_prints.checked;
    v.print_price = whole("print_price");
    v.prints_available = whole("prints_available");
    v.nudity = form.elements.nudity.checked;
    var file = form.elements.image.files[0] || null;
    var remove = !!(form.elements.remove_image && form.elements.remove_image.checked);
    // the form re-renders while saving; keep what was typed so a failed
    // save doesn't throw it away (a picked file must be picked again)
    studio.draft = Object.assign({}, studio.editing === "new" ? {} : workById(studio.editing), v);
    if (v.sell_original && v.price < MIN_PRICE || v.sell_prints && v.print_price < MIN_PRICE) {
        studio.error = "The lowest price a work or a print can be listed at is R" + MIN_PRICE + ".";
        return;
    }
    studio.error = "";
    studio.busy = true;

    // the photograph is checked before anything is saved
    (file ? imageWidth(file) : Promise.resolve(Infinity)).then(function (width) {
        if (width <= IMAGE_WIDTH) {
            studio.busy = false;
            studio.error = "That photograph is too small (" + width + " pixels wide). " +
                "Use a high-quality one more than " + IMAGE_WIDTH + " pixels wide.";
            return;
        }
        storeWork(v, file, remove);
    }, function () {
        studio.busy = false;
        studio.error = "That photograph could not be read. Try a JPEG or PNG.";
    });
}

/* Save the work's fields, then its photograph (or its removal). */
function storeWork(v, file, remove) {
    //online-start
    var call = studio.editing === "new"
        ? studioCall("create_work", { work: v })
        : studioCall("update_work", { id: studio.editing, work: v });
    call.then(function (data) {
        putLocal("works", data.work);
        if (!file && !remove) return;
        return workImageCall(data.work.id, file).then(function (img) { putLocal("works", img.work); });
    }).then(workSaved).catch(studioFailed);
    return;
    //online-end

    // Offline: the photo is kept as a small data URL in localStorage,
    // which holds only a few megabytes — hence the modest size.
    var id = studio.editing === "new" ? nextLocalId("works") : studio.editing;
    var image = file ? shrinkImage(file, IMAGE_WIDTH, 0.85).then(blobToDataUrl)
              : Promise.resolve(remove ? null : undefined);
    image.then(function (src) {
        var works = loadLocal("works");
        if (studio.editing === "new") {
            works.push(Object.assign({ id: id, artist_id: studio.artistId }, v,
                { image: src || null, review: nextReview(v.nudity, null) }));
        } else {
            works = works.map(function (w) {
                if (w.id !== id) return w;
                var next = Object.assign({}, w, v, { review: nextReview(v.nudity, w.review) });
                if (src !== undefined) next.image = src;
                if (src && v.nudity) next.review = "pending";
                return next;
            });
        }
        saveLocal("works", works);
        workSaved();
    }).catch(function () {
        studio.busy = false;
        studio.error = "That photograph could not be read. Try a JPEG or PNG.";
    });
}

function workSaved() {
    studio.busy = false;
    studio.draft = null;
    studio.editing = null;
    refreshAfterWorks();
}

function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
        var reader = new FileReader();
        reader.onload = function () { resolve(reader.result); };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}

function deleteWork(id) {
    studio.error = "";

    //online-start
    studioCall("delete_work", { id: id }).then(function () {
        workDeleted(id);
    }).catch(studioFailed);
    return;
    //online-end

    workDeleted(id);
}

/* Removing a work also lets go of it in this browser's held collection,
   so the cart never points at a work that no longer exists. */
function workDeleted(id) {
    saveLocal("works", loadLocal("works").filter(function (w) { return w.id !== id; }));
    cart.items = cart.items.filter(function (row) { return row.work_id !== id; });   // both kinds
    persistCart();
    studio.deleting = null;
    if (studio.editing === id) studio.editing = null;
    refreshAfterWorks();
}

/* Works are read from storage at render time, so a forced re-render is
   all the studio and the gallery need after a change. */
function refreshAfterWorks() {
    studio.saved = false;
    gallery.artists = rosterArtists();
}
