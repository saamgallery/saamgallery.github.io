/* ---- pricing — the two packages an artist can hang on ----
   Static copy: nothing here reads or writes data. Join opens the
   application page (apply.js) with that package chosen. The work limit and
   the commission are what we offer, not (yet) enforced anywhere. */

var PLANS = [
    {
        name: "Free",
        price: "R0",
        per: "no monthly fee",
        lede: "Exhibit and pay only when a work sells.",
        points: [
            "Up to 64 works on the wall",
            "10% commission on each sale",
            "Paystack's processing fee deducted from the payout",
            "Your own artist page and studio"
        ]
    },
    {
        name: "Unlimited",
        price: "R200",
        per: "per month",
        lede: "Exhibit a large body of work.",
        points: [
            "Unlimited works on the wall",
            "10% commission on each sale",
            "Paystack's processing fee deducted from the payout",
            "Your own artist page and studio"
        ]
    }
];

function pricingPlan(plan) {
    var id = plan.name.toLowerCase();
    return '<div class="plan">' +
               '<p class="eyebrow">' + esc(plan.name) + '</p>' +
               '<p class="plan__price">' + esc(plan.price) + '</p>' +
               '<p class="plan__per">' + esc(plan.per) + '</p>' +
               '<p class="plan__lede">' + esc(plan.lede) + '</p>' +
               '<ul class="plan__points">' +
                   plan.points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join("") +
               '</ul>' +
               '<a class="btn btn--solid btn--block" href="apply" ' +
                  'onclick="return follow(event, function () { openApply(\'' + id + '\'); })">Join</a>' +
           '</div>';
}

function pricingTemplate(state) {
    if (!state.visible) return "";
    return '<div class="fade">' +
               '<section class="hero">' +
                   '<span class="back" onclick="goHome()">' + backArrow() + 'The gallery</span>' +
                   '<h1 class="hero__title">Pricing</h1>' +
                   '<p class="hero__lede">Two ways to join the wall. Either way, SAAM handles the ' +
                   'listing, the checkout and the payment; you keep making work.</p>' +
               '</section>' +
               '<section class="plans">' + PLANS.map(pricingPlan).join("") + '</section>' +
               '<p class="plans__note">Payments are processed by Paystack, whose fee is set by Paystack ' +
               'and taken from each payment before it reaches you. ' +
               '<a href="https://paystack.com/za/pricing" target="_blank" rel="noopener">See Paystack&rsquo;s pricing</a>. ' +
               'Prices in South African rand.</p>' +
           '</div>';
}

var pricing = mount(
    document.getElementById("pricing"),
    { visible: false },
    pricingTemplate
);
