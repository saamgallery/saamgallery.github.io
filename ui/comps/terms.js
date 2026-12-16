/* ---- terms — the terms and conditions of the site ----
   Static copy, for everyone: buyers above all. What artists agree to
   (listing rules, payouts, delivery deadlines, refunds) is the artist
   agreement in artist-terms.js; the delivery deadlines and refunds are
   stated here too, from the buyer's side: keep the two in step. */

/* TERMS_VERSION goes with every order (the buyer accepts these terms at
   checkout, and orders.terms_version records which): change it, as a
   date, when the text changes materially. */
var TERMS_VERSION = "2026-12-16";
var TERMS_UPDATED = "16 December 2026";

var TERMS = [
    ["About these terms", [
        "These terms are an agreement between you and SAAM Gallery, Cape Town (“SAAM”, “we”). " +
        "They apply to everyone who uses saam.gallery: artists who exhibit and sell their work here, and " +
        "buyers who acquire it. By applying to exhibit or uploading a work you accept them, and a buyer " +
        "accepts them at checkout, before paying.",
        "Questions about these terms go to hello@saam.gallery."
    ]],
    ["For artists", [
        "Artists who exhibit at SAAM also accept the artist terms, which set out the listing rules, the " +
        "nudity review, our commission and payouts, the deadlines for delivering a sold work, and how " +
        "cancelled and refunded sales are settled. Every artist accepts them when they first choose their " +
        "studio password, and can read them at saam.gallery/artist-terms. Where the artist terms and these " +
        "terms differ on a matter between an artist and SAAM, the artist terms apply; they never reduce a " +
        "buyer’s rights under these terms.",
        "Artists exhibit on one of two packages: Free, with up to 64 works on the wall, or Unlimited, at " +
        "R200 a month. Every application is reviewed and SAAM may decline one without giving a reason."
    ]],
    ["Ownership and copyright", [
        "Artists keep the copyright in their work. By listing a work you confirm that you own it, that you " +
        "may sell it, and that it does not infringe anyone else’s rights.",
        "You give SAAM a non-exclusive, royalty-free permission to show the work and its photographs on " +
        "saam.gallery and to use them to promote you and the gallery, for as long as the work is listed " +
        "and in promotion already published.",
        "A buyer acquires the physical work only. Copyright stays with the artist, and the buyer may not " +
        "reproduce the work commercially without the artist’s permission."
    ]],
    ["Sales, delivery and returns", [
        "Prices are in South African rand and include packing. Each artist offers courier delivery, " +
        "collection from the artist, or both, at a price the artist sets (which may be free); the buyer " +
        "chooses at checkout, and it is charged once per artist on the order. SAAM charges the buyer " +
        "nothing more, and takes no commission on delivery. Import duties or taxes charged outside South " +
        "Africa are the buyer’s. A sale is complete once payment has cleared through Paystack.",
        "For courier delivery, the artist packs and sends the work, insured for its full price, within 7 " +
        "working days of the sale, and gives the buyer the tracking details. For collection, the artist " +
        "contacts the buyer within 2 working days to arrange a time and place within 7 working days of the " +
        "sale. The work is at the artist’s risk until it is delivered or collected.",
        "If an artist cannot send or hand over a work in time, for illness or any other reason, we will " +
        "tell you and you may choose to wait or to cancel for a full refund, including delivery. If a " +
        "deadline passes without word from the artist, we may cancel the sale and refund you in full. A " +
        "work not collected within 30 days of the sale, after we have tried to reach you, may be cancelled " +
        "and refunded.",
        "A work that arrives damaged must be reported to hello@saam.gallery within 48 hours of delivery, with " +
        "photographs of the work and its packaging. You may then choose a full refund or, where the artist " +
        "agrees, a repair or replacement print. A work that has not arrived within 10 working days of being " +
        "sent, and that the courier cannot find, is refunded in full.",
        "As the Electronic Communications and Transactions Act provides, a buyer may cancel a purchase " +
        "within 7 days of receiving the work, without reason. The work must be returned in the condition it " +
        "arrived in, at the buyer’s cost, and the price, including delivery, is refunded once it is back " +
        "with the artist. A work that is materially different from its listing may be returned for a full " +
        "refund, at the artist’s cost. " +
        "Nothing in these terms limits a buyer’s rights under the Consumer Protection Act."
    ]],
    ["Removal and suspension", [
        "SAAM may take down any work, or suspend or close an artist’s account, that breaks these terms, " +
        "including the listing and nudity rules. Where a work has been sold, the sale is completed or " +
        "refunded first. An artist may close their account at any time by emailing us."
    ]],
    ["Our responsibility", [
        "SAAM provides the gallery as a place for artists to show and sell their work; the contract of sale " +
        "for each work is between the artist and the buyer. As far as the law allows, SAAM is not liable for " +
        "indirect or consequential loss, and its liability for any claim is limited to the fees SAAM received " +
        "on the transaction concerned."
    ]],
    ["Privacy and your personal information", [
        "SAAM processes personal information in line with the Protection of Personal Information Act " +
        "(POPIA). SAAM Gallery is the responsible party, and our Information Officer can be reached at " +
        "hello@saam.gallery.",
        "What we collect. When you visit: an anonymised (hashed) version of your IP address, your browser " +
        "type, your approximate location (city and country, worked out from your IP address) and the pages " +
        "you view. When you enquire, apply or buy: your name and email address, what you write to us, and " +
        "for a purchase your delivery address. For artists: your account email, the details on your artist " +
        "page, your works and their photographs, and the bank details you give us for payouts.",
        "Why. To run the gallery: to answer enquiries, review applications, process and deliver sales, pay " +
        "artists, keep the site secure and prevent abuse, and understand how the site is used. We do not " +
        "sell personal information, and we only send marketing if you have asked for it.",
        "Who else handles it. Supabase stores the site’s data, in London (United Kingdom); GitHub hosts " +
        "the website; Paystack processes payments and holds artists’ payout bank details; Google " +
        "Workspace carries the gallery’s email, including the site’s notification and login emails; ipapi.co works out approximate location from IP " +
        "addresses; and Bunny Fonts serves the site’s typefaces. Where information is processed outside " +
        "South Africa, we rely on these providers being bound by data-protection law or agreements that give " +
        "it protection comparable to POPIA. A buyer’s name and delivery address are shared with the artist " +
        "who sends the work, and an enquiry (with your name and email address) is sent to the artist it is about.",
        "Your browser. The site stores a random visitor identifier, your collection (the works you are " +
        "holding) and a copy of the catalogue in your browser’s local storage, and, for artists, the " +
        "studio login. It sets no advertising or third-party tracking cookies. Clearing your browser’s " +
        "site data removes them.",
        "How long. Enquiries, applications and visit data are kept for up to two years. Orders and payout " +
        "records are kept for five years, as tax law requires. An artist’s account information is kept " +
        "while the account is open and deleted within 90 days of its closing, apart from those records.",
        "Your rights. You may ask what personal information we hold about you, and ask us to correct or delete " +
        "it, or object to how we use it, by emailing hello@saam.gallery. If you are not satisfied with our " +
        "answer, you may complain to the Information Regulator (South Africa) at inforegulator.org.za.",
        "We protect personal information with access controls: it is readable only by SAAM’s own systems, " +
        "and passwords are never stored by us in readable form. If we learn of a breach that affects you, we " +
        "will tell you and the Information Regulator as POPIA requires."
    ]],
    ["Changes and governing law", [
        "We may update these terms. The date below shows the latest version; artists are told of material " +
        "changes by email, and continuing to use the site after a change means accepting it.",
        "These terms are governed by the law of the Republic of South Africa, and the courts of South Africa " +
        "have jurisdiction."
    ]]
];

/* Addresses on the site that the terms mention: written out in the text,
   each becomes a link that opens its page in place. */
var TERMS_LINKS = { "saam.gallery/artist-terms": ["artist-terms", "openArtistTerms"] };

function termsParagraph(text) {
    var html = esc(text);
    Object.keys(TERMS_LINKS).forEach(function (address) {
        var to = TERMS_LINKS[address];
        html = html.split(esc(address)).join(
            '<a href="' + to[0] + '" onclick="return follow(event, ' + to[1] + ')">' + esc(address) + '</a>');
    });
    return '<p>' + html + '</p>';
}

/* The numbered sections of a terms page: [[heading, [paragraph, …]], …]. */
function termsSections(sections) {
    return '<section class="terms">' +
               sections.map(function (section, i) {
                   return '<div class="terms__section">' +
                              '<h2 class="terms__head"><span class="terms__num">' + (i + 1) + '</span>' +
                                  esc(section[0]) + '</h2>' +
                              '<div class="terms__body">' +
                                  section[1].map(termsParagraph).join("") +
                              '</div>' +
                          '</div>';
               }).join("") +
           '</section>';
}

function termsTemplate(state) {
    if (!state.visible) return "";
    return '<div class="fade">' +
               '<section class="hero">' +
                   '<span class="back" onclick="goHome()">' + backArrow() + 'The gallery</span>' +
                   '<h1 class="hero__title">Terms and conditions</h1>' +
                   '<p class="hero__lede">Last updated ' + esc(TERMS_UPDATED) + '.</p>' +
               '</section>' +
               termsSections(TERMS) +
           '</div>';
}

var terms = mount(
    document.getElementById("terms"),
    { visible: false },
    termsTemplate
);
