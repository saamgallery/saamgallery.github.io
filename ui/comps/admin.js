/* ---- admin — the gallery's desk: applications, approved or declined ----
   At /admin (not linked from the site). A gallery login signs in with
   email and password (the same Supabase Auth helpers as the studio);
   the `admin` edge function lets in only logins listed in
   gallery_admins (db/013).

   Approving an application emails the artist Supabase Auth's invite
   (the link opens /studio, where they choose their own password) and
   makes their artist record. "Send login link" sends it again, for an
   artist who lost or let the first one expire. Nobody at the gallery
   ever sets or sees an artist's password.

   "Invite an artist" does the same for someone the gallery asks
   itself, with no application: it's listed under Approved, marked
   as invited.

   Online builds only: the offline copy has no applications. */

var ADMIN_TABS = [["pending", "Pending"], ["approved", "Approved"], ["declined", "Declined"], ["all", "All"]];

function adminDate(iso) {
    var d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" });
}

/* A link the applicant gave, made safe to follow. */
function adminLink(link) {
    if (!link) return "";
    var href = /^https?:\/\//i.test(link) ? link
             : /^@[\w.]+$/.test(link) ? "https://instagram.com/" + link.slice(1)
             : /^[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(link) ? "https://" + link
             : "";
    return href ? '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(link) + '</a>'
                : esc(link);
}

function adminSignIn(state) {
    return '<p class="artist__medium">Sign in with your gallery login.</p>' +
           '<form class="form studio__signin-form" onsubmit="adminSignInSubmit(event)">' +
               studioField("Email", "email", "", 'required type="email" autocomplete="username"') +
               studioField("Password", "password", "", 'required type="password" autocomplete="current-password"') +
               (state.error ? '<p class="studio__error">' + esc(state.error) + '</p>' : '') +
               '<div class="studio__actions">' +
                   '<button class="btn btn--solid" type="submit"' + (state.busy ? " disabled" : "") + '>' +
                       (state.busy ? "Signing in&hellip;" : "Sign in") + '</button>' +
               '</div>' +
           '</form>';
}

function adminActions(a, state) {
    var busy = state.acting === a.id;
    if (busy) return '<p class="studio__hint">Working&hellip;</p>';
    if (state.confirming === a.id) {
        return '<p class="admin__confirm">Approve ' + esc(a.name) + '? This emails ' + esc(a.email) +
               ' an invitation to choose a password and opens their studio. Their page stays off the ' +
               'gallery until they add a work.</p>' +
               '<div class="studio__actions">' +
                   '<span class="btn btn--solid" onclick="adminDecide(' + a.id + ', \'approve\')">Approve and invite</span>' +
                   '<span class="btn btn--ghost" onclick="admin.confirming = null">Cancel</span>' +
               '</div>';
    }
    if (a.status === "approved") {
        return '<div class="studio__actions">' +
                   '<span class="btn btn--ghost" onclick="adminDecide(' + a.id + ', \'send_link\')">Send login link again</span>' +
               '</div>';
    }
    return '<div class="studio__actions">' +
               '<span class="btn btn--solid" onclick="admin.confirming = ' + a.id + '; admin.notice = \'\'">Approve</span>' +
               (a.status === "pending"
                   ? '<span class="btn btn--ghost" onclick="adminDecide(' + a.id + ', \'decline\')">Decline</span>' : '') +
           '</div>';
}

function adminCard(a, state) {
    var status = a.status === "pending" ? "Pending"
               : (a.status === "approved" ? "Approved " : "Declined ") + adminDate(a.decided_at);
    return '<article class="admin__card">' +
               '<div class="admin__card-head">' +
                   '<h2 class="admin__name">' + esc(a.name) + '</h2>' +
                   '<span class="admin__status admin__status--' + esc(a.status) + '">' + esc(status) + '</span>' +
               '</div>' +
               '<p class="admin__meta">' +
                   '<a href="mailto:' + esc(a.email) + '">' + esc(a.email) + '</a>' +
                   ' &middot; ' + (a.plan === "unlimited" ? "Unlimited" : "Free") + ' package' +
                   (a.invited ? ' &middot; invited by the gallery' : ' &middot; applied ' + esc(adminDate(a.created_at))) +
               '</p>' +
               ([a.medium, a.based].some(Boolean) || a.link
                   ? '<p class="admin__meta">' + [a.medium, a.based].filter(Boolean).map(esc).join(' &middot; ') +
                     (a.link ? ([a.medium, a.based].some(Boolean) ? ' &middot; ' : '') + adminLink(a.link) : '') + '</p>'
                   : '') +
               (a.message ? '<p class="admin__message">' + esc(a.message) + '</p>' : '<div class="admin__gap"></div>') +
               adminActions(a, state) +
           '</article>';
}

function adminInviteForm(state) {
    if (!state.inviting) {
        return '<div class="studio__actions admin__invite-open">' +
                   '<span class="btn btn--ghost" onclick="admin.inviting = true; admin.notice = \'\'; admin.error = \'\'">Invite an artist</span>' +
               '</div>';
    }
    return '<form class="form admin__invite" onsubmit="adminInvite(event)">' +
               '<p class="eyebrow">Invite an artist</p>' +
               '<p class="studio__hint">They get an email to choose a password and open their studio. ' +
               'Their page stays off the gallery until they add a work.</p>' +
               '<div class="form__pair">' +
                   studioField("Name", "name", "", 'required maxlength="200" autocomplete="off"') +
                   studioField("Email", "email", "", 'required type="email" maxlength="320" autocomplete="off"') +
               '</div>' +
               '<div class="form__pair">' +
                   studioField("Medium (optional)", "medium", "", 'maxlength="200" autocomplete="off"') +
                   studioField("Based in (optional)", "based", "", 'maxlength="200" autocomplete="off"') +
               '</div>' +
               '<label class="studio__field"><span class="eyebrow">Package</span>' +
                   '<select name="plan"><option value="free">Free</option><option value="unlimited">Unlimited</option></select>' +
               '</label>' +
               '<div class="studio__actions">' +
                   '<button class="btn btn--solid" type="submit"' + (state.busy ? " disabled" : "") + '>' +
                       (state.busy ? "Sending&hellip;" : "Send invitation") + '</button>' +
                   '<span class="btn btn--ghost" onclick="admin.inviting = false">Cancel</span>' +
               '</div>' +
           '</form>';
}

function adminList(state) {
    var apps = state.apps || [];
    var count = function (s) { return apps.filter(function (a) { return s === "all" || a.status === s; }).length; };
    var shown = apps.filter(function (a) { return state.tab === "all" || a.status === state.tab; });
    return adminInviteForm(state) +
           '<div class="admin__tabs">' +
               ADMIN_TABS.map(function (t) {
                   return '<span class="admin__tab' + (state.tab === t[0] ? ' admin__tab--on' : '') +
                          '" onclick="admin.tab = \'' + t[0] + '\'; admin.confirming = null">' +
                          t[1] + ' <span class="admin__count">' + count(t[0]) + '</span></span>';
               }).join("") +
           '</div>' +
           (state.apps === null ? '<p class="studio__empty">Loading&hellip;</p>'
            : shown.length ? shown.map(function (a) { return adminCard(a, state); }).join("")
            : '<p class="studio__empty">' + (state.tab === "pending" ? "No applications are waiting." : "None.") + '</p>');
}

function adminTemplate(state) {
    if (!state.visible) return "";
    var body = !ONLINE ? '<p class="artist__medium">The admin desk works in the online builds only.</p>'
             : !state.email ? adminSignIn(state)
             : (state.error ? '<p class="studio__error">' + esc(state.error) + '</p>' : '') +
               (state.notice ? '<p class="studio__notice">' + esc(state.notice) + '</p>' : '') +
               adminList(state);
    return '<div class="fade"><section class="artist__head admin">' +
               '<span class="back" onclick="goHome()">' + backArrow() + 'Gallery</span>' +
               '<h1 class="artist__name studio__title">Applications</h1>' +
               (state.email
                   ? '<p class="admin__who">' + esc(state.email) + (STAGING ? ' &middot; staging' : '') +
                     ' &middot; <span class="studio__link" onclick="adminSignOut()">Sign out</span></p>'
                   : '') +
               body +
           '</section></div>';
}

var admin = mount(
    document.getElementById("admin"),
    { visible: false, email: "", apps: null, tab: "pending", error: "", notice: "", busy: false,
      confirming: null, acting: null, inviting: false },
    adminTemplate
);

/* ---- Talking to the admin function (online) ---- */

//online-start
function adminCall(action, fields) {
    return accessToken().then(function (token) {
        return callFunction("admin", Object.assign({
            action: action, env: DB_ENV, link_to: studioLinkTarget()
        }, fields), token);
    });
}

function adminFailed(err) {
    admin.busy = false;
    admin.acting = null;
    var status = err && err.status;
    if (status === 401) {
        storeAuth(null);
        admin.email = "";
        admin.error = "Your session has ended. Please sign in again.";
        return;
    }
    admin.error = status === 403 ? "This login isn't a gallery admin."
                : status === 429 ? "Too many requests. Wait a minute and try again."
                : status === 502 ? "The email didn't send" + (err.body && err.body.detail ? " (" + err.body.detail + ")" : "") +
                                   ". Check Supabase's SMTP settings, then try again. Nothing was changed."
                : status === 409 ? "That application was already decided. Reload to see it."
                : "That didn't work. Check your connection and try again.";
}

function loadApplications() {
    return adminCall("applications", {}).then(function (data) {
        admin.apps = data.applications;
    });
}

//online-end

/* Back on /admin with a stored login: check it is an admin's. */
function resumeAdmin() {
    //online-start
    if (admin.email || !loadAuth()) return;
    adminCall("me", {}).then(function (data) {
        admin.email = data.email;
        admin.error = "";
        return loadApplications();
    }).catch(function (err) {
        if (err && err.status === 403) { admin.error = ""; return; }   // an artist's login: just ask
        adminFailed(err);
    });
    //online-end
}

function adminSignInSubmit(event) {
    event.preventDefault();
    //online-start
    var form = event.target;
    admin.error = "";
    admin.busy = true;
    authRequest("password", { email: form.elements.email.value.trim(), password: form.elements.password.value })
        .then(function () { return adminCall("me", {}); })
        .then(function (data) {
            admin.busy = false;
            admin.email = data.email;
            return loadApplications();
        })
        .catch(function (err) {
            if (err && err.status === 400 && err.body && err.body.error_code === "invalid_credentials") {
                admin.busy = false;
                admin.error = "That email and password do not match.";
                return;
            }
            if (err && err.status === 403) storeAuth(null);
            adminFailed(err);
        });
    //online-end
}

/* approve, decline or send_link, for one application. */
function adminDecide(id, action) {
    //online-start
    admin.error = "";
    admin.notice = "";
    admin.confirming = null;
    admin.acting = id;
    adminCall(action, { id: id }).then(function (data) {
        admin.acting = null;
        var a = data.application;
        admin.apps = admin.apps.map(function (x) { return x.id === a.id ? a : x; });
        admin.notice = action === "decline" ? a.name + " is declined. No email was sent; reply to them yourself."
                     : data.sent === "invite" ? "An invitation is on its way to " + a.email + ". Its link works once."
                     : "A link to choose a password is on its way to " + a.email + ". " +
                       "They already had a login, so it's a password reset email. Its link works once.";
    }).catch(adminFailed);
    //online-end
}

/* Invite someone directly: sent at once, listed under Approved. */
function adminInvite(event) {
    event.preventDefault();
    //online-start
    var v = formValues(event.target, ["name", "email", "medium", "based", "plan"]);
    var taken = (admin.apps || []).filter(function (a) {
        return a.status === "approved" && a.email.toLowerCase() === v.email.toLowerCase();
    })[0];
    if (taken && !confirm(v.email + " was already approved (" + taken.name + "). Send them a new link instead?")) return;
    admin.error = "";
    admin.notice = "";
    if (taken) { admin.inviting = false; return adminDecide(taken.id, "send_link"); }
    admin.busy = true;
    adminCall("invite", v).then(function (data) {
        admin.busy = false;
        admin.inviting = false;
        admin.apps = [data.application].concat(admin.apps || []);
        admin.tab = "approved";
        admin.notice = data.sent === "invite"
            ? "An invitation is on its way to " + data.application.email + ". Its link works once."
            : data.application.email + " already had a login, so they were sent a link to choose a new password.";
    }).catch(function (err) {
        if (err && err.status === 400) { admin.busy = false; admin.error = "Give a name and a valid email."; return; }
        adminFailed(err);
    });
    //online-end
}

function adminSignOut() {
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
    admin.email = "";
    admin.apps = null;
    admin.notice = "";
    admin.error = "";
}
