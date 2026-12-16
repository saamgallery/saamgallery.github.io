/* ---- terms — the terms and conditions, for artists and buyers ----
   Static copy. The listing rules here (the R200 minimum, the nudity
   review and its fee) are also enforced in the studio and the `studio`
   function: keep MIN_PRICE and REVIEW_FEE in step with this text. */

var TERMS_UPDATED = "11 December 2026";

var TERMS = [
    ["About these terms", [
        "These terms are an agreement between you and SAAM Gallery, Cape Town (“SAAM”, “we”). " +
        "They apply to everyone who uses saam.gallery: artists who exhibit and sell their work here, and " +
        "buyers who acquire it. By applying to exhibit, uploading a work or buying one, you accept them.",
        "Questions about these terms go to hello@saam.gallery."
    ]],
    ["Exhibiting at SAAM", [
        "Artists exhibit on one of two packages. Free: no monthly fee, up to 64 works on the wall. " +
        "Unlimited: R200 a month, with no limit on the number of works.",
        "Every application is reviewed and SAAM may decline one without giving a reason. Your account is " +
        "personal: keep your login to yourself, and you are responsible for what is done with it.",
        "You must be at least 18, and entitled to sell every work you list."
    ]],
    ["Listing rules", [
        "Every work must be listed at R200 or more, and so must each print of a work.",
        "Photographs and images of works must be of high quality: sharp, well lit, true to the work\u2019s " +
        "colours and showing the whole work. To discourage copying, every image is resized to 400 pixels " +
        "wide when it is uploaded, so the image you provide must be more than 400 pixels wide and of high " +
        "quality. SAAM may remove a work whose images are not.",
        "The title, medium, size and year must describe the work accurately.",
        "Works may not be sexual, violent or illegal, and may not promote hatred, harassment or harm. " +
        "SAAM decides whether a work meets these rules."
    ]],
    ["Nudity", [
        "A work that contains nudity must be marked by ticking “Contains nudity” when it is uploaded. " +
        "It is then sent to an independent panel for approval, and is only shown on the site once the panel " +
        "has approved it. A new photograph of the work is reviewed again.",
        "The review costs R50 per work submitted, charged whether or not the work is approved.",
        "Uploading a work that contains nudity without marking it for approval may result in financial " +
        "penalties or removal from SAAM Gallery."
    ]],
    ["Payouts and fees", [
        "SAAM takes a 10% commission on the price of every work and print sold, on both packages. Payments " +
        "are processed by Paystack. Paystack’s processing fee is shared between the artist and SAAM in " +
        "proportion to what each receives, so the artist’s share is 90% of the price less 90% of the fee.",
        "The artist’s share is split from the payment when the buyer pays, and Paystack settles it " +
        "directly into the bank account the artist gives in the studio, on Paystack’s settlement schedule " +
        "(usually the next working day). The artist must keep those details correct; SAAM is told whenever " +
        "they change. An artist’s works can be bought only once their payout account is connected to " +
        "Paystack.",
        "Because artists are paid before the work is delivered, an artist whose sale is cancelled or " +
        "refunded (a return within the cancellation period, a work not sent on time, or one that arrives " +
        "damaged) must repay their share within 7 days of being asked. SAAM may also deduct it from the " +
        "artist’s later sales. Artists are responsible for their own income tax and, where it applies, VAT.",
        "The Unlimited package is billed monthly in advance and can be cancelled at any time; it then ends " +
        "at the close of the month already paid for, with no refund for that month. An artist who moves to " +
        "Free with more than 64 works chooses which 64 remain on the wall; the rest are taken down until " +
        "there is room. SAAM may change its fees with 30 days’ notice by email."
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
        "contacts the buyer within 2 working days to arrange a time and place. The work is at the " +
        "artist’s risk until it is delivered or collected.",
        "A work that arrives damaged must be reported to hello@saam.gallery within 48 hours of delivery, with " +
        "photographs of the work and its packaging.",
        "As the Electronic Communications and Transactions Act provides, a buyer may cancel a purchase " +
        "within 7 days of receiving the work, without reason. The work must be returned in the condition it " +
        "arrived in, at the buyer’s cost, and the price is refunded once it is back with the artist. " +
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

function termsTemplate(state) {
    if (!state.visible) return "";
    return '<div class="fade">' +
               '<section class="hero">' +
                   '<span class="back" onclick="goHome()">' + backArrow() + 'The gallery</span>' +
                   '<h1 class="hero__title">Terms and conditions</h1>' +
                   '<p class="hero__lede">Last updated ' + esc(TERMS_UPDATED) + '.</p>' +
               '</section>' +
               '<section class="terms">' +
                   TERMS.map(function (section, i) {
                       return '<div class="terms__section">' +
                                  '<h2 class="terms__head"><span class="terms__num">' + (i + 1) + '</span>' +
                                      esc(section[0]) + '</h2>' +
                                  '<div class="terms__body">' +
                                      section[1].map(function (p) { return '<p>' + esc(p) + '</p>'; }).join("") +
                                  '</div>' +
                              '</div>';
                   }).join("") +
               '</section>' +
           '</div>';
}

var terms = mount(
    document.getElementById("terms"),
    { visible: false },
    termsTemplate
);
