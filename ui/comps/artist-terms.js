/* ---- artist-terms — the agreement every artist accepts ----
   Static copy. An artist accepts it when they first choose their
   password, and again whenever ARTIST_TERMS_VERSION changes: the
   studio stays closed until they do (studioTermsGate), and the `studio`
   function refuses changes from an artist who hasn't accepted the
   current version. Keep ARTIST_TERMS_VERSION the same as
   supabase/functions/_shared/artist.ts, and change both together
   (and TERMS_UPDATED below) when the text changes materially.
   The listing rules (MIN_PRICE, REVIEW_FEE) and the delivery
   deadlines are also stated in the general terms (terms.js), from
   the buyer's side: keep the two in step. */

var ARTIST_TERMS_VERSION = "2026-12-16";
var ARTIST_TERMS_UPDATED = "16 December 2026";

var ARTIST_TERMS = [
    ["About this agreement", [
        "This agreement is between you, the artist, and SAAM Gallery, Cape Town (“SAAM”, “we”). It sets " +
        "out how you exhibit and sell your work on saam.gallery, what you must do when a work sells, and " +
        "what happens when a sale is cancelled or refunded.",
        "You accept it when you first choose your studio password, and again whenever we change it: the " +
        "studio asks you to accept the new version before you can make changes. The general terms and " +
        "conditions of saam.gallery, including how we handle personal information, also apply to you. If " +
        "this agreement and the general terms say different things about anything between you and SAAM, " +
        "this agreement applies. Nothing in it reduces a buyer’s rights under the general terms or the law.",
        "In this agreement a “working day” is Monday to Friday, other than a South African public " +
        "holiday, and “the sale” is the moment the buyer’s payment clears through Paystack and the sale " +
        "email is sent to you. Questions go to hello@saam.gallery."
    ]],
    ["Your account and package", [
        "You exhibit on one of two packages. Free: no monthly fee, up to 64 works on the wall. Unlimited: " +
        "R200 a month, with no limit on the number of works. The Unlimited package is billed monthly in " +
        "advance and can be cancelled at any time; it then ends at the close of the month already paid " +
        "for, with no refund for that month. If you move to Free with more than 64 works, you choose which " +
        "64 remain on the wall and the rest are taken down until there is room.",
        "You must be at least 18. Your studio login is personal: keep it to yourself, and you are " +
        "responsible for everything done with it. Tell us at once if you think someone else has used it.",
        "Keep your email address, delivery options and payout bank account correct. We email you about " +
        "sales, and we are told whenever your bank account changes."
    ]],
    ["Listing your work", [
        "You may list only work you made yourself and are entitled to sell. Every work must be listed at " +
        "R200 or more, and so must each print of a work.",
        "The title, medium, size, year and photographs must describe the work accurately. Photographs must " +
        "be sharp, well lit, true to the work’s colours and show the whole work. Every image is resized to " +
        "400 pixels wide on upload, so the image you provide must be more than 400 pixels wide. We may " +
        "remove a work whose images or description are not good enough.",
        "Works may not be sexual, violent or illegal, and may not promote hatred, harassment or harm. We " +
        "decide whether a work meets these rules.",
        "Keep your listings current. If a work is sold, given away, damaged or otherwise no longer " +
        "available, mark it unavailable in your studio within 24 hours. Keep the number of prints on offer " +
        "no higher than you can actually supply. If a buyer pays for a work you can no longer supply, the " +
        "sale is refunded as set out under “Refunds: who pays what”, as your responsibility."
    ]],
    ["Nudity", [
        "A work that contains nudity must be marked by ticking “Contains nudity” when it is uploaded. It " +
        "is then sent to an independent panel and is shown only once the panel approves it. A new " +
        "photograph of the work is reviewed again.",
        "The review costs R50 per work submitted, charged whether or not the work is approved. Uploading " +
        "a work that contains nudity without marking it may result in financial penalties or removal from " +
        "SAAM Gallery."
    ]],
    ["Prices, commission and payouts", [
        "You set the price of each work and print, and the price of each delivery option you offer. Prices " +
        "are in South African rand and include packing.",
        "SAAM takes a 10% commission on the price of every work and print sold, on both packages, and takes " +
        "no commission on delivery. Payments are processed by Paystack, whose processing fee is shared " +
        "between you and SAAM in proportion to what each receives. Your share is therefore 90% of the price " +
        "of your works, plus your delivery price, less your part of the fee.",
        "Your share is split from the payment when the buyer pays and Paystack settles it directly into " +
        "your payout bank account on its settlement schedule (usually the next working day). Your works " +
        "can be bought only once your payout account is connected. Because you are paid before the work " +
        "is delivered, you agree to repay your share of any sale that is later cancelled or refunded, as " +
        "set out below.",
        "We may change our fees, or the time at which payouts are made (for example, to pay you once the " +
        "work has been delivered), with 30 days’ notice by email. You are responsible for your own income " +
        "tax and, where it applies, VAT."
    ]],
    ["When a work sells", [
        "We email you each sale of your work: what was bought, the delivery option the buyer chose, and " +
        "the buyer’s name, email address and, for courier delivery, delivery address. Check your email at " +
        "least every working day while you have works on the wall.",
        "Use the buyer’s details only to deliver the sale and deal with any return. Do not add the buyer " +
        "to a mailing list or share their details with anyone except your courier.",
        "Every sale is between you and the buyer. You must honour it at the price and with the delivery " +
        "option shown on the order, and may not ask the buyer for more money or to pay outside saam.gallery."
    ]],
    ["Delivery timelines", [
        "Courier delivery. Pack the work and hand it to a reputable courier within 7 working days of the " +
        "sale, insured for at least the full price the buyer paid for it. Send the courier’s name and the " +
        "tracking number to the buyer, and copy hello@saam.gallery, within 1 working day of sending it. " +
        "Deliver only to the address on the order.",
        "Packing. Pack every work to survive a courier: rigid protection for the face and corners, glass " +
        "taped or replaced with acrylic, canvases and frames boxed, and works on paper and prints sent " +
        "flat between boards or rolled in a sturdy tube. Include the title, your name and, if you wish, a " +
        "signed certificate or note.",
        "Collection. Contact the buyer within 2 working days of the sale to arrange a time and place, in " +
        "the city shown on your delivery options, and offer at least one time within 7 working days of the " +
        "sale. Hand the work over in person, and keep a record of the handover (a message from the buyer " +
        "confirming they have it is enough).",
        "Risk. The work is at your risk until it is delivered to the buyer’s address or collected. Loss or " +
        "damage before then, including in the courier’s hands, is yours to put right, through your " +
        "courier’s insurance or otherwise.",
        "If the buyer cannot be reached or does not collect. Tell us if the buyer has not answered you " +
        "within 3 working days, or has not collected within 14 days of the first time you offered. We will " +
        "try to reach them. If they still have not collected 30 days after the sale, we may cancel the " +
        "sale; the work goes back on your wall and the sale is refunded as set out below, without counting " +
        "against you."
    ]],
    ["Delays, illness and missed deadlines", [
        "If you cannot meet a deadline, for illness, an emergency or any other reason, tell us at " +
        "hello@saam.gallery before the deadline passes, with the reason and the date by which you can send " +
        "or hand over the work. We will tell the buyer, who may choose to wait or to cancel for a full " +
        "refund. We will normally agree one extension of up to 7 working days; a longer one only if the " +
        "buyer agrees.",
        "A delay you report in time, and that you then keep to, never counts against you, though a buyer " +
        "who chooses to cancel because of it is refunded and you repay your share.",
        "If a deadline passes and you have not sent the work, arranged collection or told us why, we will " +
        "contact you. If the work is still not sent, or you have not answered, within 2 working days of our " +
        "message, we may cancel the sale and refund the buyer in full, as your responsibility."
    ]],
    ["Damage, loss and returns", [
        "Damage in transit. A buyer must report a work that arrives damaged to us within 48 hours of " +
        "delivery, with photographs of the work and its packaging. We will send you the report. You claim " +
        "from your courier’s insurance. The buyer chooses a full refund or, where you both agree, a repair " +
        "or a replacement print at no cost to them.",
        "Loss. If tracking shows the work has not been delivered within 10 working days of being sent and " +
        "the courier cannot find it, the buyer is refunded in full and you claim from your courier.",
        "Not as described. If a work is materially different from its listing, the buyer may return it " +
        "for a full refund as the Consumer Protection Act provides. You pay for the return.",
        "Cancellation without reason. As the Electronic Communications and Transactions Act provides, a " +
        "buyer may cancel within 7 days of receiving the work, without giving a reason, and return it in " +
        "the condition it arrived in, at their own cost. Tell us within 2 working days of receiving a " +
        "returned work, and in what condition it arrived; the buyer is then refunded. If it comes back " +
        "damaged through the buyer’s fault, tell us with photographs before the refund is made.",
        "Nothing in this agreement limits a buyer’s rights under South African consumer law, and you agree " +
        "to honour those rights."
    ]],
    ["Refunds: who pays what", [
        "We make every refund to the buyer through Paystack. Only your part of an order is refunded: a " +
        "buyer’s purchases from other artists on the same order are not affected.",
        "As your responsibility, the buyer is refunded in full, including delivery, and you repay your " +
        "whole share, together with any Paystack fee on your part of the order that is not returned to " +
        "SAAM. This applies when a work is not sent or made available for collection on time and the delay " +
        "was not reported and agreed; when you can no longer supply a work that was bought; when a work is " +
        "not as described; and when a work is lost or damaged because it was badly packed, not insured or " +
        "not sent as agreed.",
        "Not as your responsibility, the buyer is refunded in full, including delivery, and you repay your " +
        "share as you received it, while SAAM bears its commission and its part of the fee. This applies " +
        "when the buyer cancels within the 7-day cooling-off period, cancels because of a delay you " +
        "reported in time, does not collect, or receives a work damaged or lost in transit although you " +
        "packed and insured it properly. Any insurance payout you receive is yours.",
        "Repay what you owe within 7 days of our request, by EFT to the account we give you. We may also " +
        "deduct it from any amount SAAM owes you, including later sales. Until it is repaid we may take " +
        "your works off the wall, and we may recover it by any lawful means."
    ]],
    ["Reliability", [
        "Buyers trust the gallery to deliver. If, within any 12 months, you twice miss a deadline without " +
        "reporting the delay in time, or you do not repay an amount you owe when asked, we may suspend your " +
        "listings or close your account. Delays you report in time, and buyers who do not collect, are not " +
        "counted."
    ]],
    ["Ownership and copyright", [
        "You keep the copyright in your work. By listing a work you confirm that you own it, that you may " +
        "sell it, and that it does not infringe anyone else’s rights.",
        "You give SAAM a non-exclusive, royalty-free permission to show the work and its photographs on " +
        "saam.gallery and to use them to promote you and the gallery, for as long as the work is listed " +
        "and in promotion already published.",
        "A buyer acquires the physical work only; the copyright stays with you."
    ]],
    ["Suspension and closing your account", [
        "We may take down any work, or suspend or close your account, if you break this agreement. You " +
        "may close your account at any time by emailing hello@saam.gallery.",
        "Either way, any sale already made must still be delivered, or refunded as set out above, and " +
        "anything you owe SAAM remains owing."
    ]],
    ["Responsibility", [
        "SAAM provides the gallery as a place for you to show and sell your work. You sell as an " +
        "independent artist, not as SAAM’s employee or agent. You are responsible for your works, their " +
        "descriptions, their delivery and your dealings with buyers, and you agree to make good any loss " +
        "SAAM suffers because you break this agreement.",
        "As far as the law allows, SAAM is not liable to you for indirect or consequential loss, and its " +
        "liability for any claim is limited to the fees SAAM received on the transaction concerned."
    ]],
    ["Changes and governing law", [
        "We may change this agreement. We will email you at least 30 days before a material change takes " +
        "effect, and ask you to accept the new version in your studio. If you do not accept it, you may " +
        "close your account; sales already made are completed under the version you accepted.",
        "This agreement is governed by the law of the Republic of South Africa, and the courts of South " +
        "Africa have jurisdiction."
    ]]
];

function artistTermsTemplate(state) {
    if (!state.visible) return "";
    return '<div class="fade">' +
               '<section class="hero">' +
                   '<span class="back" onclick="goHome()">' + backArrow() + 'The gallery</span>' +
                   '<h1 class="hero__title">Artist terms</h1>' +
                   '<p class="hero__lede">The agreement between SAAM and every artist who exhibits here. ' +
                       'Last updated ' + esc(ARTIST_TERMS_UPDATED) + '.</p>' +
               '</section>' +
               termsSections(ARTIST_TERMS) +
           '</div>';
}

var artistTerms = mount(
    document.getElementById("artist-terms"),
    { visible: false },
    artistTermsTemplate
);
