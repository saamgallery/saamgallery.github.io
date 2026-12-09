/* ---- apply — an artist's application to join, on a package ----
   Opened from a package's Join button (that package preselected) or at
   /apply. The fields are read on submit and kept in `values`, so a
   re-render (sending, an error) never clears what was typed. */

function applyField(state, name, attrs) {
    return '<input ' + attrs + ' name="' + name + '" value="' + esc(state.values[name] || "") + '">';
}

function applyPlans(state) {
    return '<div class="choice" role="radiogroup" aria-label="Package">' +
               PLANS.map(function (plan) {
                   var id = plan.name.toLowerCase();
                   return '<label class="choice__opt">' +
                              '<input type="radio" name="plan" value="' + id + '"' +
                                  (state.plan === id ? ' checked' : '') + '>' +
                              '<span class="choice__name">' + esc(plan.name) + '</span>' +
                              '<span class="choice__price">' + esc(plan.price) + ' ' + esc(plan.per) + '</span>' +
                          '</label>';
               }).join("") +
           '</div>';
}

function applyTemplate(state) {
    if (!state.visible) return "";

    var body = state.sent
        ? '<div class="apply__sent">' +
              '<p class="enquiry__sent">Thank you. We look at every application and will reply ' +
              'by email within five working days.</p>' +
              '<span class="btn btn--ghost" onclick="goHome()">Back to the gallery</span>' +
          '</div>'
        : '<form class="form apply__form" onsubmit="sendApplication(event)">' +
              '<p class="eyebrow">Package</p>' +
              applyPlans(state) +
              '<p class="eyebrow apply__group">About you</p>' +
              '<div class="form__pair">' +
                  applyField(state, "name", 'required placeholder="Name"') +
                  applyField(state, "email", 'required type="email" placeholder="Email"') +
              '</div>' +
              '<div class="form__pair">' +
                  applyField(state, "medium", 'required placeholder="Medium, e.g. Oil on linen"') +
                  applyField(state, "based", 'required placeholder="Where you work from"') +
              '</div>' +
              applyField(state, "link", 'placeholder="Portfolio or Instagram (optional)"') +
              '<textarea required name="message" rows="6" placeholder="Tell us about your work">' +
                  esc(state.values.message || "") + '</textarea>' +
              honeypot() +
              '<p class="apply__terms">By applying you agree to the ' +
                  '<a href="terms" onclick="return follow(event, openTerms)">terms and conditions</a>.</p>' +
              (state.error ? '<p class="form__error">' + esc(state.error) + '</p>' : '') +
              '<button class="btn btn--solid" type="submit"' + (state.busy ? ' disabled' : '') + '>' +
                  (state.busy ? 'Sending&hellip;' : 'Send application') + '</button>' +
          '</form>';

    return '<div class="fade">' +
               '<section class="hero">' +
                   '<a class="back" href="pricing" onclick="return follow(event, openPricing)">' +
                       backArrow() + 'Pricing</a>' +
                   '<h1 class="hero__title">Apply</h1>' +
                   '<p class="hero__lede">Tell us about yourself and your work. ' +
                   'We review every application and reply by email.</p>' +
               '</section>' +
               '<section class="apply">' + body + '</section>' +
           '</div>';
}

var apply = mount(
    document.getElementById("apply"),
    { visible: false, plan: "free", values: {}, sent: false, error: "", busy: false },
    applyTemplate
);

function sendApplication(event) {
    event.preventDefault();
    var f = event.target.elements;
    var values = {};
    ["name", "email", "medium", "based", "link", "message"].forEach(function (k) { values[k] = f[k].value; });
    apply.values = values;
    apply.plan = f.plan.value || "free";

    //online-start
    apply.error = "";
    apply.busy = true;
    callFunction("apply", {
        token: sessionToken(), env: DB_ENV, plan: apply.plan,
        name: values.name, email: values.email, medium: values.medium,
        based: values.based, link: values.link, message: values.message,
        website: f.website.value
    }).then(function () {
        apply.busy = false;
        apply.sent = true;
        apply.values = {};
    }).catch(function (err) {
        apply.busy = false;
        apply.error = err && err.status === 429
            ? "You have sent a few already. Please try again later."
            : "That did not send. Check your connection and try again.";
    });
    return;
    //online-end

    // Offline build: the application is acknowledged in the browser only.
    apply.sent = true;
}
