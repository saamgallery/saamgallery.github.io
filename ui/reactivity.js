/* ============================================================
   reactivity.js — the unframe reactive core.

   Two primitives, no framework, no dependencies:

     reactive(obj, onChange)   wrap an object (and its nested objects
                               and arrays) in a Proxy; any set/delete
                               calls onChange. The `_draft` key is
                               exempt — it holds in-flight edit text
                               that must not force a re-render.

     mount(root, state, tpl)   create a reactive state object, render
                               tpl(state) into root, and re-render on
                               every mutation. Returns the reactive
                               object; assigning to it *is* how the UI
                               updates.

   Templates are pure string builders: state in, HTML string out, never
   touching the DOM. render() owns the DOM under root.

   A re-render does not throw the old DOM away: patch() walks the new
   markup beside the live nodes and changes only what differs. So what
   someone has typed, focus, scroll and file picks survive a re-render
   (say, a button turning to "Sending…"), images are not reloaded, and a
   `.fade` entrance animation plays when an element first appears, not
   again on every state change. An element whose `data-key` differs
   from the one in its place is replaced rather than patched — give a
   view's wrapper a key (the artist's id, say) to make it enter afresh.
   ============================================================ */

function reactive(obj, onChange) {
    if (obj === null || typeof obj !== "object") return obj;

    // wrap nested objects/arrays up front so deep mutations notify too
    Object.keys(obj).forEach(function (key) {
        if (key !== "_draft" && obj[key] !== null && typeof obj[key] === "object") {
            obj[key] = reactive(obj[key], onChange);
        }
    });

    return new Proxy(obj, {
        set: function (target, key, value) {
            if (key !== "_draft" && value !== null && typeof value === "object") {
                value = reactive(value, onChange);
            }
            var previous = target[key];
            target[key] = value;
            // `length` fires alongside the element write on array pushes;
            // skipping it keeps one mutation to one render.
            if (key !== "_draft" && previous !== value && key !== "length") onChange();
            return true;
        },
        deleteProperty: function (target, key) {
            delete target[key];
            if (key !== "_draft") onChange();
            return true;
        }
    });
}

function mount(root, state, templateFn) {
    var scheduled = false;

    var last = null;
    function render() {
        if (!root) return;
        var html = templateFn(data);
        if (html === last) return;      // nothing changed on screen
        last = html;
        patch(root, html);
    }

    // Coalesce a burst of mutations in one handler into a single render.
    function schedule() {
        if (scheduled) return;
        scheduled = true;
        Promise.resolve().then(function () {
            scheduled = false;
            render();
        });
    }

    var data = reactive(state, schedule);
    render();
    return data;
}

/* Make root's children match `html`, reusing the nodes already there.
   Nodes are matched in order; a node of another type or tag (or with
   another data-key) is replaced, along with everything inside it. */
function patch(root, html) {
    var tpl = document.createElement("template");
    tpl.innerHTML = html;
    patchChildren(root, tpl.content);
}

function sameNode(a, b) {
    return a.nodeType === b.nodeType && a.nodeName === b.nodeName &&
        (a.nodeType !== 1 || a.getAttribute("data-key") === b.getAttribute("data-key"));
}

function patchChildren(parent, next) {
    var cur = parent.firstChild, src = next.firstChild;
    while (src) {
        var after = src.nextSibling;
        if (!cur) {
            parent.appendChild(src);
        } else if (sameNode(cur, src)) {
            patchNode(cur, src);
            cur = cur.nextSibling;
        } else {
            var old = cur;
            cur = cur.nextSibling;
            parent.replaceChild(src, old);
        }
        src = after;
    }
    while (cur) {
        var gone = cur;
        cur = cur.nextSibling;
        parent.removeChild(gone);
    }
}

function patchNode(el, src) {
    if (el.nodeType !== 1) {
        if (el.nodeValue !== src.nodeValue) el.nodeValue = src.nodeValue;
        return;
    }

    // Form fields keep what was typed or ticked, unless the template
    // itself now says something different (a form refilled or cleared).
    var tag = el.nodeName;
    var wasValue = el.getAttribute("value"), wasChecked = el.hasAttribute("checked"),
        wasSelected = el.hasAttribute("selected");

    var i, name;
    for (i = el.attributes.length - 1; i >= 0; i--) {
        name = el.attributes[i].name;
        if (!src.hasAttribute(name)) el.removeAttribute(name);
    }
    for (i = 0; i < src.attributes.length; i++) {
        name = src.attributes[i].name;
        if (el.getAttribute(name) !== src.attributes[i].value) el.setAttribute(name, src.attributes[i].value);
    }

    if (tag === "INPUT") {
        if (wasValue !== src.getAttribute("value")) el.value = src.getAttribute("value") || "";
        if (wasChecked !== src.hasAttribute("checked")) el.checked = src.hasAttribute("checked");
        return;
    }
    if (tag === "OPTION" && wasSelected !== src.hasAttribute("selected")) el.selected = src.hasAttribute("selected");
    if (tag === "TEXTAREA") {
        if (el.defaultValue !== src.textContent) {
            el.defaultValue = src.textContent;
            el.value = src.textContent;
        }
        return;
    }
    patchChildren(el, src);
}

/* HTML-escape anything that came from data, so a title with an
   ampersand or a quote can never break out of the markup. */
function esc(value) {
    return String(value === null || value === undefined ? "" : value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}
