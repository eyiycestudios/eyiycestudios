(function () {
    "use strict";

    var business = window.PRINT_NETWORK_PROFILE;
    var content = document.querySelector("[data-pn-profile-content]");
    if (!business || !content) return;

    function escapeHtml(value) {
        return String(value == null ? "" : value).replace(/[&<>"']/g, function (character) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character];
        });
    }

    function tel(phone) {
        return "tel:" + String(phone || "").replace(/[^\d+]/g, "");
    }

    function actionLinks() {
        var actions = [];
        (business.phones || []).forEach(function (phone) {
            if (phone) actions.push('<a href="' + escapeHtml(tel(phone)) + '"><i class="ion-md-call" aria-hidden="true"></i> Call ' + escapeHtml(phone) + "</a>");
        });
        if (business.whatsapp) {
            actions.push('<a href="https://wa.me/' + escapeHtml(String(business.whatsapp).replace(/\D/g, "")) + '" target="_blank" rel="noopener"><i class="ion-logo-whatsapp" aria-hidden="true"></i> WhatsApp</a>');
        }
        if (business.website) {
            actions.push('<a class="is-secondary" href="' + escapeHtml(business.website) + '" target="_blank" rel="noopener"><i class="ion-md-globe" aria-hidden="true"></i> Website</a>');
        }
        actions.push('<button type="button" class="is-secondary pn-profile-quote" data-pn-profile-quote><i class="ion-md-document" aria-hidden="true"></i> Request a Quote</button>');
        document.querySelector("[data-pn-profile-actions]").innerHTML = actions.join("");
    }

    function list(items, renderItem) {
        if (!items || !items.length) return "<p>Not provided in the checked public sources.</p>";
        return "<ul>" + items.map(renderItem).join("") + "</ul>";
    }

    function contacts() {
        var entries = [];
        (business.phones || []).forEach(function (phone) {
            entries.push('<div class="pn-contact-row"><dt>Phone</dt><dd><a href="' + escapeHtml(tel(phone)) + '">' + escapeHtml(phone) + "</a></dd></div>");
        });
        if (business.whatsapp) entries.push('<div class="pn-contact-row"><dt>Confirmed WhatsApp</dt><dd><a href="https://wa.me/' + escapeHtml(String(business.whatsapp).replace(/\D/g, "")) + '" target="_blank" rel="noopener">' + escapeHtml(business.whatsapp) + "</a></dd></div>");
        if (business.email) entries.push('<div class="pn-contact-row"><dt>Email</dt><dd><a href="mailto:' + escapeHtml(business.email) + '">' + escapeHtml(business.email) + "</a></dd></div>");
        if (business.website) entries.push('<div class="pn-contact-row"><dt>Website</dt><dd><a href="' + escapeHtml(business.website) + '" target="_blank" rel="noopener">' + escapeHtml(business.website) + "</a></dd></div>");
        (business.social || []).forEach(function (url) {
            entries.push('<div class="pn-contact-row"><dt>Business social link</dt><dd><a href="' + escapeHtml(url) + '" target="_blank" rel="noopener">Open public profile</a></dd></div>');
        });
        if (business.address || business.town || business.region) {
            var address = [business.address, business.town, business.region, "Cameroon"].filter(Boolean).join(", ");
            entries.push('<div class="pn-contact-row"><dt>Address</dt><dd>' + escapeHtml(address) + '<br><a href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address) + '" target="_blank" rel="noopener">Search this address in Maps</a></dd></div>');
        }
        entries.push('<div class="pn-contact-row"><dt>Opening hours</dt><dd>' + escapeHtml(business.hours || "Not provided in the checked public sources.") + "</dd></div>");
        entries.push('<div class="pn-contact-row"><dt>Delivery or collection</dt><dd>' + escapeHtml(business.delivery || "Not provided in the checked public sources.") + "</dd></div>");
        return "<dl>" + entries.join("") + "</dl>";
    }

    function correctionUrl(kind) {
        var message = "Hello EyiyceSTUDIOS, I would like to " + kind + " the Print Network listing for " + business.name + " in " + business.town + ". Please contact me about the requested change. Details: ";
        return "https://wa.me/237673455986?text=" + encodeURIComponent(message);
    }

    content.innerHTML = '<div class="catalog-shell pn-profile-layout">' +
        '<section class="pn-profile-section"><span class="catalog-eyebrow pn-eyebrow">About the business</span><h2>About</h2><p>' + escapeHtml(business.about || business.summary) + "</p></section>" +
        '<section class="pn-profile-section"><span class="catalog-eyebrow pn-eyebrow">Documented capabilities</span><h2>Printing services</h2><div class="pn-profile-tags">' + (business.services || []).map(function (service) { return '<span class="pn-service-tag">' + escapeHtml(service) + "</span>"; }).join("") + "</div></section>" +
        '<section class="pn-profile-section pn-contact-section"><div><span class="catalog-eyebrow pn-eyebrow">Contact and location</span><h2>Business details</h2><p>Confirm prices, availability and specifications directly with the business.</p></div>' + contacts() + "</section>" +
        `<section class="pn-profile-section pn-listing-section"><span class="catalog-eyebrow pn-eyebrow">Listing information</span><h2>About this listing</h2><p>Information last checked online: <strong>${escapeHtml(business.checkedOnline)}</strong>. This is not a phone-call check or a quality assessment.</p><p>This listing does not establish an EyiyceSTUDIOS partnership. Please confirm current contact details, prices, availability and specifications with the printer.</p><p>Business claims are reviewed for ownership before any record is changed.</p><div class="pn-listing-actions"><a href="${escapeHtml(correctionUrl("correct"))}" target="_blank" rel="noopener">Suggest a Correction</a><a href="${escapeHtml(correctionUrl("claim"))}" target="_blank" rel="noopener">Claim This Business</a></div><h3>Public sources</h3>${list(business.sources, function (source) { return '<li><a href="' + escapeHtml(source) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(new URL(source).hostname) + ' listing</a></li>'; })}</section>` +
        '<section class="pn-profile-section pn-related-section"><span class="catalog-eyebrow pn-eyebrow">Same-town listings</span><h2>Related businesses</h2><div class="pn-related-grid" data-pn-related>Loading…</div></section>' +
        "</div>";

    actionLinks();
    document.querySelector("[data-pn-design-link]").href = "https://wa.me/237673455986?text=" + encodeURIComponent("Hello Eyiyce Studios, I need a design for printing. I found " + business.name + " in " + business.town + " through your Print Network. My project is: ");

    var dataUrl = "../businesses.json";
    var embedded = document.getElementById("pn-related-data");
    var relatedData = embedded ? Promise.resolve().then(function () { return JSON.parse(embedded.textContent); }) : fetch(dataUrl, { credentials: "same-origin" }).then(function (response) {
        if (!response.ok) throw new Error("Unable to load related listings.");
        return response.json();
    });
    relatedData.then(function (data) {
        var related = (data.businesses || []).filter(function (item) {
            return item.slug !== business.slug && item.published !== false && item.town.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() === business.town.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        });
        var target = document.querySelector("[data-pn-related]");
        if (!related.length) {
            target.innerHTML = '<a class="pn-related-back" href="../index.html">Browse the full Print Network <i class="ion-md-arrow-forward" aria-hidden="true"></i></a>';
            return;
        }
        target.innerHTML = related.map(function (item) {
            return '<a class="pn-related-item" href="../' + encodeURIComponent(item.slug) + '/index.html"><span>' + escapeHtml(item.town + " · " + item.region) + "</span><strong>" + escapeHtml(item.name) + '</strong><span>View business <i class="ion-md-arrow-forward" aria-hidden="true"></i></span></a>';
        }).join("");
    }).catch(function () {
        document.querySelector("[data-pn-related]").innerHTML = '<a class="pn-related-back" href="../index.html">Browse the full Print Network</a>';
    });
}());