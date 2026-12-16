/* ---- cart — the held collection, checkout and confirmation ----
   Online, Pay stores the order and goes to Paystack to pay for
   the works; Paystack sends the buyer back with ?reference=…, and
   resumePayment() asks the `payment` function how it went. Each artist
   on the order is delivered as the buyer chooses from what that artist
   offers (courier, self pickup or both, each with its own price, charged
   once per artist); nothing is invoiced afterwards. Until the env takes card payment
   (no Paystack key: production before the live account is approved),
   checkout only says purchases open soon. Offline, the order is only
   acknowledged in the browser. */

/* A cart row: { id, work_id, kind: "original" | "print", qty }. Rows
   saved before prints existed have no kind: they hold the original. */
function rowKind(row) { return row.kind === "print" ? "print" : "original"; }
function rowQty(row)  { return rowKind(row) === "print" ? Math.max(1, row.qty || 1) : 1; }

function cartRow(workId, kind) {
    return cart.items.filter(function (row) {
        return row.work_id === workId && rowKind(row) === kind;
    })[0];
}

/* The add buttons, shared with the artist list and the lightbox: one for
   the original and one for prints, each sold (out), already held, or
   addable. A work that sells neither has none. */
function addButtons(work, classes) {
    var out = "";
    if (sellsOriginal(work)) out += addButton(work, classes, "original");
    if (sellsPrints(work)) out += addButton(work, classes, "print");
    return out;
}

function addButton(work, classes, kind) {
    var print = kind === "print";
    if (!offerOpen(work, kind)) {
        return '<span class="' + classes + ' btn--ghost btn--muted">' +
                   (print ? "Prints sold out" : "Original sold") + '</span>';
    }
    if (cartRow(work.id, kind)) {
        return '<span class="' + classes + ' btn--held">' +
                   (print ? "Print in collection" : "Original in collection") + '</span>';
    }
    return '<span class="' + classes + ' btn--solid" onclick="addToCart(' + work.id + ', \'' + kind + '\')">' +
               (print ? "Add a print" : "Add the original") + '</span>';
}

function cartLine(row) {
    var work = workById(row.work_id);
    if (!work) return "";
    var a = artistOf(work);
    var kind = rowKind(row), qty = rowQty(row);
    var what = kind === "print"
        ? 'Print &middot; ' + rand(work.print_price) + (qty > 1 ? ' &times; ' + qty : '')
        : 'Original &middot; ' + rand(work.price);
    var stepper = kind === "print"
        ? '<span class="cart__qty">' +
              '<span class="cart__step" onclick="changeQty(' + row.id + ', -1)">&minus;</span>' +
              '<span>' + qty + '</span>' +
              '<span class="cart__step" onclick="changeQty(' + row.id + ', 1)">+</span>' +
          '</span>'
        : '';
    return '<div class="cart__line">' +
               '<div class="cart__thumb">' + frame(work, "64px", "default") + '</div>' +
               '<div>' +
                   '<p class="cart__title">' + esc(work.title) + '</p>' +
                   '<p class="cart__sub">' + esc(a ? a.name : "") + ' &middot; ' + what + '</p>' +
                   stepper +
               '</div>' +
               '<span class="cart__remove" onclick="removeFromCart(' + row.id + ')">Remove</span>' +
           '</div>';
}

/* The artists on the order, in the order their works were added. */
function cartArtists() {
    var seen = {};
    return cart.items.map(function (row) {
        var work = workById(row.work_id);
        return work && artistOf(work);
    }).filter(function (a) {
        if (!a || seen[a.id]) return false;
        seen[a.id] = true;
        return true;
    });
}

/* The buyer's delivery for one artist: their choice, if the artist still
   offers it, else the artist's first option. */
function deliveryFor(a) {
    var options = deliveryOptions(a);
    var chosen = cart.delivery[a.id];
    return options.filter(function (o) { return o.method === chosen; })[0] || options[0];
}

function deliveryTotal() {
    return cartArtists().reduce(function (sum, a) { return sum + deliveryFor(a).price; }, 0);
}

/* Only an order with a courier on it needs a shipping address. */
function cartShipped() {
    return cartArtists().some(function (a) { return deliveryFor(a).method === "courier"; });
}

/* One artist's delivery: a choice when they offer both, else what they offer. */
function cartDelivery(a) {
    var options = deliveryOptions(a), current = deliveryFor(a);
    var choices = options.map(function (o) {
        var label = deliveryLabel(o.method, a) + ' &middot; ' + feeLabel(o.price);
        if (options.length === 1) return '<p class="cart__sub">' + label + '</p>';
        return '<label class="cart__choice">' +
                   '<input type="radio" name="delivery-' + a.id + '" value="' + o.method + '"' +
                       (o.method === current.method ? ' checked' : '') +
                       ' onchange="chooseDelivery(' + a.id + ', \'' + o.method + '\')"> ' + label +
               '</label>';
    }).join("");
    return '<div class="cart__delivery">' +
               '<p class="cart__title">' + esc(a.name) + '</p>' + choices +
           '</div>';
}

function chooseDelivery(artistId, method) {
    var next = Object.assign({}, cart.delivery);
    next[artistId] = method;
    cart.delivery = next;
}

function cartBody(state) {
    if (state.stage === "cart" && state.items.length === 0) {
        return '<p class="cart__empty">Nothing held yet. Add a work from any artist page ' +
               'and it is reserved for 48 hours.</p>';
    }

    if (state.stage === "cart") {
        return '<div>' +
                   state.items.map(cartLine).join("") +
                   '<p class="eyebrow cart__eyebrow">Delivery</p>' +
                   cartArtists().map(cartDelivery).join("") +
                   '<div class="cart__total cart__total--sub"><span>Works</span><span>' + rand(worksTotal()) + '</span></div>' +
                   '<div class="cart__total cart__total--sub"><span>Delivery</span><span>' + feeLabel(deliveryTotal()) + '</span></div>' +
                   '<div class="cart__total"><span>Total</span><span>' + cartTotal() + '</span></div>' +
                   '<p class="cart__note">Prices include packing. Each artist sends or hands over their own work.</p>' +
                   '<span class="btn btn--solid btn--block" onclick="toCheckout()">Checkout</span>' +
               '</div>';
    }

    // Online, nothing can be bought until the env takes card payment.
    if (state.stage === "checkout" && ONLINE && state.payable === null) {
        return '<p class="cart__empty">One moment&hellip;</p>';
    }
    if (state.stage === "checkout" && ONLINE && !state.payable) {
        return '<div>' +
                   '<p class="cart__done">Purchases open soon.</p>' +
                   '<p class="cart__note">Card payment is being activated, and works can&rsquo;t be bought ' +
                   'just yet. Your collection stays saved in this browser, so you can come back to it. ' +
                   'To ask about a work in the meantime, use Enquire on its artist&rsquo;s page.</p>' +
                   '<span class="btn btn--ghost btn--block" onclick="backToCart()">Back to collection</span>' +
               '</div>';
    }

    if (state.stage === "checkout") {
        return '<form class="form" onsubmit="placeOrder(event)">' +
                   '<p class="cart__sub">' + cartCount() + ' item(s) &middot; ' + cartTotal() + '</p>' +
                   '<input required name="name" placeholder="Full name" autocomplete="name">' +
                   '<input required name="email" type="email" placeholder="Email" autocomplete="email">' +
                   // the address is for the courier; a disabled fieldset is neither shown nor required
                   '<fieldset class="cart__address"' + (cartShipped() ? '' : ' disabled') + '>' +
                       '<input required name="address" placeholder="Shipping address" autocomplete="street-address">' +
                       '<div class="form__pair">' +
                           '<input required name="city" placeholder="City" autocomplete="address-level2">' +
                           '<input required name="country" placeholder="Country" autocomplete="country-name">' +
                       '</div>' +
                   '</fieldset>' +
                   honeypot() +
                   '<label class="cart__choice cart__terms">' +
                       '<input type="checkbox" name="accept_terms" required> ' +
                       '<span>I accept the <a href="terms" target="_blank" rel="noopener">terms and conditions</a>, ' +
                       'including delivery, returns and refunds.</span>' +
                   '</label>' +
                   '<p class="cart__note">' + (ONLINE
                       ? 'You pay securely through Paystack. ' + deliveryNote()
                       : 'No payment is taken here. This is the offline demo.') + '</p>' +
                   (state.error ? '<p class="form__error">' + esc(state.error) + '</p>' : '') +
                   '<button class="btn btn--solid btn--block" type="submit"' + (state.busy ? ' disabled' : '') + '>' +
                       (state.busy ? (ONLINE ? 'Going to Paystack&hellip;' : 'Placing order&hellip;')
                                   : (ONLINE ? 'Pay ' + cartTotal() : 'Place order')) + '</button>' +
                   '<span class="btn--quiet" onclick="backToCart()">Back to collection</span>' +
               '</form>';
    }

    if (state.stage === "verifying") {
        return '<p class="cart__empty">Checking your payment with Paystack&hellip;</p>';
    }

    return '<div>' + (DONE[state.result] || DONE.placed) +
               '<span class="btn btn--ghost btn--block" onclick="closeCart()">Back to the gallery</span>' +
           '</div>';
}

/* What happens after payment, by the deliveries chosen. */
function deliveryNote() {
    var artists = cartArtists();
    var courier = artists.some(function (a) { return deliveryFor(a).method === "courier"; });
    var cities = [];
    artists.forEach(function (a) {
        if (deliveryFor(a).method === "pickup" && a.based && cities.indexOf(a.based) < 0) cities.push(a.based);
    });
    var pickup = artists.some(function (a) { return deliveryFor(a).method === "pickup"; });
    return (courier ? 'Couriered works are sent insured, and the artist emails you the tracking details. ' : '') +
           (pickup ? 'For a work you collect' + (cities.length ? ' in ' + esc(cities.join(" or ")) : '') +
                     ', the artist emails you to arrange a time and place. ' : '');
}

/* The confirmation, by how the order ended (cart.result). */
var DONE = {
    placed:     '<p class="cart__done">Thank you. Your order is with the gallery.</p>' +
                '<p class="cart__note">This is the offline demo: nothing was charged or sent.</p>',
    paid:       '<p class="cart__done">Thank you. Your payment has been received.</p>' +
                '<p class="cart__note">We have emailed you a confirmation with the delivery details, and ' +
                'Paystack emails your receipt. The artist emails you about delivery: the tracking details ' +
                'once a work is sent, or a time to collect it.</p>',
    processing: '<p class="cart__done">Thank you. Your payment is still being processed.</p>' +
                '<p class="cart__note">Paystack emails your receipt once it clears. The artist then ' +
                'emails you about delivery or collection.</p>',
    oversold:   '<p class="cart__done">Your payment was received, but a work sold moments before it.</p>' +
                '<p class="cart__note">The gallery will refund you for it and be in touch by email.</p>',
    mismatch:   '<p class="cart__done">Your payment was received.</p>' +
                '<p class="cart__note">The gallery needs to check it and will be in touch by email.</p>'
};

function cartTemplate(state) {
    if (!state.open) return "";
    var heading = state.stage === "checkout"  ? "Checkout"
                : state.stage === "verifying" ? "Payment"
                : state.stage === "done"      ? (state.result === "processing" ? "Processing" : "Confirmed")
                : "Your collection";

    return '<div class="overlay overlay--dark" onclick="closeCart()">' +
               '<aside class="cart" onclick="stopClick(event)">' +
                   '<div class="cart__head">' +
                       '<p class="cart__heading">' + heading + '</p>' +
                       '<span class="btn--quiet" onclick="closeCart()">Close</span>' +
                   '</div>' +
                   cartBody(state) +
               '</aside>' +
           '</div>';
}

var cart = mount(
    document.getElementById("cart"),
    { open: false, stage: "cart", items: [], delivery: {}, error: "", busy: false, result: "placed", payable: null },
    cartTemplate
);

/* The cart's state, `delivery`: { <artist id>: "courier" | "pickup" },
   the buyer's choices; an artist with none gets their first option. */
function worksTotal() {
    return cart.items.reduce(function (sum, row) {
        var work = workById(row.work_id);
        return sum + (work ? unitPrice(work, rowKind(row)) * rowQty(row) : 0);
    }, 0);
}

/* What the buyer pays: the works and each artist's delivery. */
function cartTotal() {
    return rand(worksTotal() + deliveryTotal());
}

/* Pieces held: an original counts one, prints count their quantity. */
function cartCount() {
    return cart.items.reduce(function (n, row) { return n + rowQty(row); }, 0);
}

/* Every mutation writes the model back to its localStorage key, then
   nudges the header — the two mounts stay in step through the data. */
function persistCart() {
    saveLocal("cart_items", cart.items);
    header.count = cartCount();
}

function addToCart(workId, kind) {
    kind = kind === "print" ? "print" : "original";
    var work = workById(workId);
    if (!work || !offerOpen(work, kind) || cartRow(workId, kind)) return;
    cart.items = cart.items.concat([{ id: nextLocalId("cart_items"), work_id: workId, kind: kind, qty: 1 }]);
    persistCart();
    cart.stage = "cart";
    cart.open = true;
}

/* More or fewer prints of one work: at least one, at most what is left. */
function changeQty(rowId, delta) {
    cart.items = cart.items.map(function (row) {
        if (row.id !== rowId) return row;
        var work = workById(row.work_id);
        var most = work ? Math.max(1, work.prints_available || 1) : 1;
        return Object.assign({}, row, { qty: Math.min(most, Math.max(1, rowQty(row) + delta)) });
    });
    persistCart();
}

/* Rows still buyable, with print quantities trimmed to what is left —
   run whenever the catalogue changes. */
function liveCartItems(rows) {
    return rows.filter(function (row) {
        var work = workById(row.work_id);
        return work && offerOpen(work, rowKind(row));
    }).map(function (row) {
        if (rowKind(row) !== "print") return row;
        var left = workById(row.work_id).prints_available;
        return Object.assign({}, row, { kind: "print", qty: Math.min(rowQty(row), left) });
    });
}

function removeFromCart(rowId) {
    cart.items = cart.items.filter(function (row) { return row.id !== rowId; });
    persistCart();
}

function openCart() {
    if (cart.stage === "done") cart.stage = "cart";
    cart.open = true;
}

function closeCart() {
    if (cart.stage === "verifying") return;
    // leaving a confirmed order clears the held works and starts over
    if (cart.stage === "done") {
        cart.items = [];
        persistCart();
        cart.stage = "cart";
    }
    cart.open = false;
}

function toCheckout() {
    cart.error = "";
    cart.stage = "checkout";
    //online-start
    // Card payment is live once the env has a Paystack key; until then
    // checkout says purchases open soon. Asked once per visit; if the
    // question fails, the form shows and `order` itself refuses.
    if (!payableAsked) {
        payableAsked = true;
        callFunction("order", { action: "status", env: DB_ENV }).then(function (data) {
            cart.payable = data.payable === true;
        }).catch(function () { payableAsked = false; cart.payable = true; });
    }
    //online-end
}
var payableAsked = false;
function backToCart() { cart.stage = "cart"; }

function placeOrder(event) {
    event.preventDefault();
    var f = event.target.elements;
    if (!f.accept_terms.checked) {
        cart.error = "Please accept the terms and conditions to continue.";
        return;
    }

    //online-start
    cart.error = "";
    cart.busy = true;
    callFunction("order", {
        token: sessionToken(), env: DB_ENV,
        items: cart.items.map(function (row) {
            return { work_id: row.work_id, kind: rowKind(row), qty: rowQty(row) };
        }),
        delivery: cartArtists().reduce(function (out, a) {
            out[a.id] = deliveryFor(a).method;
            return out;
        }, {}),
        name: f.name.value, email: f.email.value, address: f.address.value,
        city: f.city.value, country: f.country.value, website: f.website.value,
        terms_version: TERMS_VERSION,
        return_url: document.baseURI
    }).then(function (data) {
        if (data.authorization_url) {
            location.assign(data.authorization_url);    // pay on Paystack; it sends the buyer back
            return;
        }
        cart.busy = false;
        cart.result = "placed";
        cart.stage = "done";
    }).catch(function (err) {
        cart.busy = false;
        if (err && err.status === 503) {          // payments not live: back to the notice
            cart.payable = false;
            return;
        }
        if (err && err.status === 400 && err.body && err.body.error === "delivery") {
            // an artist changed what they offer: refresh, and the collection shows the new options
            loadCatalogue().then(showSite);
            cart.error = "An artist has just changed how they deliver. Check the delivery in your " +
                         "collection and try again.";
            return;
        }
        if (err && err.status === 409 && err.body.error === "no_payout") {
            var waiting = (err.body.work_ids || []).map(function (id) {
                var w = workById(id);
                return w ? w.title : "one work";
            }).join(", ");
            cart.error = "Not for sale online yet: " + waiting + ". The artist is still setting up " +
                         "payouts. Remove it from your collection to buy the rest.";
            return;
        }
        if (err && err.status === 409) {
            // someone else got there first: refresh the catalogue and say which
            var gone = (err.body.work_ids || []).map(function (id) {
                var w = workById(id);
                return w ? w.title : "one work";
            }).join(", ");
            // the fresh catalogue drops what has sold and trims print counts
            loadCatalogue().then(showSite);
            cart.error = "No longer available as held: " + gone + ". Check your collection and try again.";
            return;
        }
        cart.error = err && err.status === 429
            ? "Too many orders from here just now. Please try again later."
            : err && err.status === 502
            ? "Payment could not be started just now. Nothing was charged; please try again."
            : "The order did not go through. Check your connection and try again.";
    });
    return;
    //online-end

    // Offline build: the order is acknowledged in the browser only.
    cart.result = "placed";
    cart.stage = "done";
}

//online-start
/* Back from Paystack (paid, or cancelled): the address carries
   ?reference=…. Take it off the address, then ask `payment` how it went.
   Paid → the confirmation, and a fresh catalogue so the works show sold.
   Not paid → back to checkout, the held works untouched. */
function resumePayment() {
    var reference = new URLSearchParams(location.search).get("reference");
    if (!reference) return;
    history.replaceState(null, "", location.pathname);
    cart.open = true;
    cart.stage = "verifying";
    callFunction("payment", { reference: reference }).then(function (data) {
        if (data.status === "unpaid" || data.status === "pending") {
            cart.error = "The payment was not completed, so nothing was charged. You can try again.";
            cart.stage = "checkout";
            return;
        }
        cart.result = DONE[data.status] ? data.status : "paid";
        cart.stage = "done";
        loadCatalogue().then(showSite);
    }).catch(function () {
        cart.result = "processing";
        cart.stage = "done";
    });
}
//online-end
