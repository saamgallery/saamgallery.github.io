/* ---- gallery — the home view: hero, sample works, every artist ---- */

/* The hero quotes take turns: each page load shows the next one. The
   pick is made once per load, so re-renders don't change it. */
var HERO_QUOTES = [
    { text: "I can do things you cannot, you can do things I cannot; together we can do great things.",
      by: "Mother Teresa" },
    { text: "A society grows great when old men plant trees whose shade they know they shall never sit in.",
      by: "Greek proverb" },
];
var heroQuote = (function () {
    var i = 0;
    try {
        var last = localStorage.getItem("hero_quote");
        i = last === null ? 0 : (Number(last) + 1) % HERO_QUOTES.length || 0;
        localStorage.setItem("hero_quote", String(i));
    } catch (e) { /* storage blocked: always the first */ }
    return HERO_QUOTES[i];
})();

function galleryHero() {
    return '<section class="hero">' +
               '<p class="eyebrow">Cape Town &middot; est. 2019</p>' +
               '<h1 class="hero__title">A Curated Virtual Gallery</h1>' +
               '<p class="hero__lede">&ldquo;' + esc(heroQuote.text) + '&rdquo; &mdash; ' + esc(heroQuote.by) + '</p>' +
           '</section>';
}

/* The works, a page at a time. The artists are put in random order,
   each artist's works shuffled, and then one work is taken from each
   artist in turn, round and round, so no artist crowds the top. The
   order is made once per visit, so re-renders (the cart changing)
   don't reshuffle it; it is made again only when works appear that it
   doesn't hold (the database arriving), and works that have since
   gone are dropped. */
var SAMPLE_PAGE = 6;
var sampleOrder = [];

function shuffled(list) {
    var out = list.slice();
    for (var i = out.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = out[i]; out[i] = out[j]; out[j] = t;
    }
    return out;
}

function sampleWorks() {
    var works = loadLocal("works").filter(onWall);
    var byId = {};
    works.forEach(function (w) { byId[w.id] = w; });

    if (works.some(function (w) { return sampleOrder.indexOf(w.id) < 0; })) {
        var byArtist = {};
        works.forEach(function (w) { (byArtist[w.artist_id] = byArtist[w.artist_id] || []).push(w.id); });
        var piles = shuffled(Object.keys(byArtist)).map(function (k) { return shuffled(byArtist[k]); });
        sampleOrder = [];
        for (var round = 0; sampleOrder.length < works.length; round++) {
            piles.forEach(function (pile) { if (round < pile.length) sampleOrder.push(pile[round]); });
        }
    }
    return sampleOrder.filter(function (id) { return byId[id]; }).map(function (id) { return byId[id]; });
}

function gallerySample(work) {
    var a = artistOf(work);
    return '<div class="sample__work">' +
               '<a href="' + esc(workPath(work)) + '" onclick="return follow(event, function () { openLightbox(' + work.id + '); })">' +
                   frame(work, "300px", "pointer") +
               '</a>' +
               '<p class="sample__title"><em>' + esc(work.title) + '</em>, ' + esc(work.year) + '</p>' +
               '<p class="sample__meta">' + esc(work.medium) + '</p>' +
               (a ? '<a class="sample__artist" href="' + esc(artistPath(a.id)) + '" ' +
                       'onclick="return follow(event, function () { openArtist(' + a.id + '); })">' +
                       esc(a.name) + '</a>' : '') +
           '</div>';
}

function gallerySamples(shown) {
    var works = sampleWorks();
    if (!works.length) return "";
    return '<section class="sample">' +
               '<p class="eyebrow">Works</p>' +
               '<div class="sample__grid">' + works.slice(0, shown).map(gallerySample).join("") + '</div>' +
               (works.length > shown
                   ? '<div class="sample__more"><button class="btn btn--ghost" type="button" ' +
                         'onclick="gallery.shown += SAMPLE_PAGE">Load more</button></div>'
                   : '') +
           '</section>';
}

/* The call to artists: join the wall, on either package. */
function galleryJoin() {
    return '<section class="join">' +
               '<div class="join__inner">' +
                   '<p class="eyebrow">For artists</p>' +
                   '<h2 class="join__title">Exhibit your work at SAAM</h2>' +
                   '<p class="join__lede">Exhibit your work, with a community, in a curated virtual ' +
                   'gallery and reach a large base of collectors.</p>' +
                   '<div class="join__actions">' +
                       '<a class="btn btn--solid" href="apply" onclick="return follow(event, function () { openApply(); })">Join</a>' +
                       '<a class="btn btn--ghost" href="pricing" onclick="return follow(event, openPricing)">See pricing</a>' +
                   '</div>' +
               '</div>' +
           '</section>';
}

function galleryArtists(artists) {
    if (!artists.length) {
        // before the first artists are hung (production at launch)
        return '<section class="roster">' +
                   '<p class="eyebrow">Artists</p>' +
                   '<p class="join__lede">Our first artists are joining now. Check back soon, or ' +
                   'apply above to exhibit with them.</p>' +
               '</section>';
    }
    return '<section class="roster">' +
               '<p class="eyebrow">Artists</p>' +
               '<ul class="roster__list">' +
                   artists.map(function (a) {
                       return '<li><a class="roster__name" href="' + esc(artistPath(a.id)) + '" ' +
                                  'onclick="return follow(event, function () { openArtist(' + a.id + '); })">' +
                                  esc(a.name) + '</a></li>';
                   }).join("") +
               '</ul>' +
           '</section>';
}

function galleryTemplate(state) {
    if (!state.visible) return "";
    return galleryHero() + gallerySamples(state.shown) + galleryJoin() + galleryArtists(state.artists);
}

var gallery = mount(
    document.getElementById("gallery"),
    { visible: true, artists: [], shown: SAMPLE_PAGE },
    galleryTemplate
);
