/* ---- gallery — the home view: hero, one row per artist ---- */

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

function galleryRow(artist, index) {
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
                   '<p class="row__number">' + esc(String(index + 1).padStart(2, "0")) + '</p>' +
                   '<h2 class="row__name">' + esc(artist.name) + '</h2>' +
                   '<p class="row__medium">' + esc(artist.medium) + '</p>' +
                   '<p class="row__short">' + esc(artist.short) + '</p>' +
                   '<a class="underlined" href="' + esc(artistPath(artist.id)) + '" ' +
                      'onclick="return follow(event, function () { openArtist(' + artist.id + '); })">View artist</a>' +
               '</div>' +
               '<div class="wall">' + wall + '</div>' +
           '</section>';
}

function galleryTemplate(state) {
    if (!state.visible) return "";
    return galleryHero() + state.artists.map(galleryRow).join("");
}

var gallery = mount(
    document.getElementById("gallery"),
    { visible: true, artists: [] },
    galleryTemplate
);
