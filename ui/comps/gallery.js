/* ---- gallery — the home view: hero, sample works, every artist ---- */

function galleryHero() {
    return '<section class="hero">' +
               '<p class="eyebrow">Cape Town &middot; est. 2019</p>' +
               '<h1 class="hero__title">A Curated Virtual Gallery</h1>' +
               '<p class="hero__lede">&ldquo;I can do things you cannot, you can do things I cannot; ' +
               'together we can do great things.&rdquo; &mdash; Mother Teresa</p>' +
           '</section>';
}

/* A few works drawn at random from the whole catalogue. The pick is kept
   for the visit, so re-renders (the database arriving, the cart
   changing) don't reshuffle it; works that have since gone are dropped
   and the gaps refilled. */
var SAMPLE_COUNT = 4;
var sampleIds = [];

function sampleWorks() {
    var works = loadLocal("works").filter(onWall);
    var byId = {};
    works.forEach(function (w) { byId[w.id] = w; });
    sampleIds = sampleIds.filter(function (id) { return byId[id]; });

    var rest = works.filter(function (w) { return sampleIds.indexOf(w.id) < 0; });
    while (sampleIds.length < SAMPLE_COUNT && rest.length) {
        sampleIds.push(rest.splice(Math.floor(Math.random() * rest.length), 1)[0].id);
    }
    return sampleIds.map(function (id) { return byId[id]; });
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

function gallerySamples() {
    var works = sampleWorks();
    if (!works.length) return "";
    return '<section class="sample">' +
               '<p class="eyebrow">Sample works</p>' +
               '<div class="sample__grid">' + works.map(gallerySample).join("") + '</div>' +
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
    return galleryHero() + gallerySamples() + galleryJoin() + galleryArtists(state.artists);
}

var gallery = mount(
    document.getElementById("gallery"),
    { visible: true, artists: [] },
    galleryTemplate
);
