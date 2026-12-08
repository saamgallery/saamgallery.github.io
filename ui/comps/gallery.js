/* ---- gallery — the home view: hero, sample works, one row per artist ---- */

/* Each artist row shows three works at staggered heights, the way the
   design hangs them: tall, short-and-dropped, middling. */
var ROW_SHAPE = [
    { height: 376, offset: 0 },
    { height: 238, offset: 104 },
    { height: 312, offset: 40 }
];

function galleryHero() {
    return '<section class="hero">' +
               '<p class="eyebrow">Cape Town &middot; est. 2019</p>' +
               '<h1 class="hero__title">A Curated Virtual Gallery</h1>' +
               '<p class="hero__lede">&ldquo;I can do things you cannot, you can do things I cannot; ' +
               'together we can do great things.&rdquo; &mdash; Mother Teresa</p>' +
           '</section>';
}

function galleryRow(artist) {
    var works = worksOf(artist.id).slice(0, 3);

    var wall = works.map(function (work, i) {
        var shape = ROW_SHAPE[i] || ROW_SHAPE[0];
        return '<div class="wall__work" style="margin-top:' + shape.offset + 'px">' +
                   '<a href="' + esc(workPath(work)) + '" onclick="return follow(event, function () { openLightbox(' + work.id + '); })">' +
                       frame(work, shape.height + "px", "pointer") +
                   '</a>' +
                   '<p class="caption"><em>' + esc(work.title) + '</em>, ' + esc(work.year) +
                       '<br>' + priceLabel(work) + '</p>' +
               '</div>';
    }).join("");

    return '<section class="row">' +
               '<div class="row__intro">' +
                   '<h2 class="row__name">' + esc(artist.name) + '</h2>' +
                   '<p class="row__medium">' + esc(artist.medium) + '</p>' +
                   '<p class="row__short">' + esc(artist.short) + '</p>' +
                   '<a class="underlined" href="' + esc(artistPath(artist.id)) + '" ' +
                      'onclick="return follow(event, function () { openArtist(' + artist.id + '); })">View artist</a>' +
               '</div>' +
               '<div class="wall">' + wall + '</div>' +
           '</section>';
}

/* A few works drawn at random from the whole catalogue. The pick is kept
   for the visit, so re-renders (the database arriving, the cart
   changing) don't reshuffle it; works that have since gone are dropped
   and the gaps refilled. */
var SAMPLE_COUNT = 4;
var sampleIds = [];

function sampleWorks() {
    var works = loadLocal("works");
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
               '<p class="sample__artist">' + esc(a ? a.name : "") + '</p>' +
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

function galleryTemplate(state) {
    if (!state.visible) return "";
    return galleryHero() + gallerySamples() + state.artists.map(galleryRow).join("");
}

var gallery = mount(
    document.getElementById("gallery"),
    { visible: true, artists: [] },
    galleryTemplate
);
