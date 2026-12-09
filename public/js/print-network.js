(function () {
    "use strict";

    var grid = document.querySelector("[data-pn-grid]");
    if (!grid) return;

    var state = { businesses: [], town: "", region: "", query: "", limit: 9, selectedBusiness: null };
    var searchInput = document.querySelector("[data-pn-search]");
    var regionSelect = document.querySelector("[data-pn-region]");
    var townList = document.querySelector("[data-pn-towns]");
    var resultCount = document.querySelector("[data-pn-count]");
    var emptyState = document.querySelector("[data-pn-empty]");
    var moreButton = document.querySelector("[data-pn-more]");

    function escapeHtml(value) {
        return String(value == null ? "" : value).replace(/[&<>"']/g, function (character) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character];
        });
    }

    function normalize(value) {
        return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    }

    function phoneLink(phone) {
        var digits = String(phone || "").replace(/[^\d+]/g, "");
        return digits ? "tel:" + digits : "";
    }

    function updateUrl() {
        var params = new URLSearchParams(window.location.search);
        ["town", "region", "q"].forEach(function (key) { params.delete(key); });
        if (state.town) params.set("town", state.town);
        if (state.region) params.set("region", state.region);
        if (state.query) params.set("q", state.query);
        var query = params.toString();
        if (window.location.protocol === "file:") return;
        history.replaceState(null, "", window.location.pathname + (query ? "?" + query : "") + window.location.hash);
    }

    function filteredBusinesses() {
        var query = normalize(state.query);
        return state.businesses.filter(function (business) {
            var matchesTown = !state.town || normalize(business.town) === normalize(state.town);
            var matchesRegion = !state.region || normalize(business.region) === normalize(state.region);
            var searchable = [business.name, business.town, business.region, business.neighbourhood, business.address]
                .concat(business.services || []).join(" ");
            return matchesTown && matchesRegion && (!query || normalize(searchable).indexOf(query) !== -1);
        });
    }

    function cardMarkup(business) {
        var services = (business.services || []).slice(0, 4).map(function (service) {
            return '<span class="pn-service-tag">' + escapeHtml(service) + "</span>";
        }).join("");
        var location = [business.neighbourhood, business.town].filter(Boolean).join(", ");
        var phoneText = (business.phones || []).join(" · ");
        var callButtons = (business.phones || []).map(function (phone) {
            var href = phoneLink(phone);
            return href ? '<a class="pn-action pn-action--call" href="' + escapeHtml(href) + '"><i class="ion-md-call" aria-hidden="true"></i> Call</a>' : "";
        }).join("");
        var whatsapp = business.whatsapp ? '<a class="pn-action pn-action--whatsapp" href="https://wa.me/' + escapeHtml(String(business.whatsapp).replace(/\D/g, "")) + '" target="_blank" rel="noopener"><i class="ion-logo-whatsapp" aria-hidden="true"></i> WhatsApp</a>' : "";
        return '<article class="catalog-card pn-card">' +
            '<div class="pn-card__top"><div class="pn-logo-placeholder" aria-hidden="true"><i class="ion-md-print"></i></div><span class="pn-region-mark">' + escapeHtml(business.region || "Cameroon") + '</span></div>' +
            '<div class="pn-card__body"><p class="pn-location"><i class="ion-md-pin" aria-hidden="true"></i> ' + escapeHtml(location || business.town) + '</p>' +
            '<h3>' + escapeHtml(business.name) + '</h3><p class="pn-card__summary">' + escapeHtml(business.summary) + '</p>' +
            '<div class="pn-tags" aria-label="Documented services">' + services + '</div>' +
            (phoneText ? '<p class="pn-phone"><strong>Phone:</strong> <span>' + escapeHtml(phoneText) + '</span></p>' : '<p class="pn-phone pn-phone--missing">No public phone number in the checked source.</p>') +
            '<div class="pn-card__actions"><a class="pn-action pn-action--primary" href="' + encodeURIComponent(business.slug) + '/index.html">View Business <i class="ion-md-arrow-forward" aria-hidden="true"></i></a>' +
            callButtons + whatsapp + '<button class="pn-action pn-action--quote" type="button" data-pn-quote="' + escapeHtml(business.id) + '"><i class="ion-md-document" aria-hidden="true"></i> Request a Quote</button></div></div></article>';
    }

    function renderTownFilters() {
        var townCounts = {};
        var towns = [];
        state.businesses.forEach(function (business) {
            var key = normalize(business.town);
            if (!townCounts[key]) townCounts[key] = { label: business.town, count: 0 };
            townCounts[key].count += 1;
        });
        Object.keys(townCounts).forEach(function (key) { towns.push(townCounts[key]); });
        towns.sort(function (a, b) { return a.label.localeCompare(b.label, "en", { sensitivity: "base" }); });
        townList.innerHTML = '<button type="button" class="pn-town-chip' + (!state.town ? " is-active" : "") + '" data-town="" aria-pressed="' + (!state.town) + '">All Towns <span>' + state.businesses.length + "</span></button>" +
            towns.map(function (town) {
                var active = normalize(state.town) === normalize(town.label);
                return '<button type="button" class="pn-town-chip' + (active ? " is-active" : "") + '" data-town="' + escapeHtml(town.label) + '" aria-pressed="' + active + '">' + escapeHtml(town.label) + " <span>" + town.count + "</span></button>";
            }).join("");

        var regions = Array.from(new Set(state.businesses.map(function (business) { return business.region; }).filter(Boolean)));
        regions.sort(function (a, b) { return a.localeCompare(b, "en", { sensitivity: "base" }); });
        regionSelect.innerHTML = '<option value="">All regions</option>' + regions.map(function (region) {
            return '<option value="' + escapeHtml(region) + '">' + escapeHtml(region) + "</option>";
        }).join("");
        regionSelect.value = regions.find(function (region) { return normalize(region) === normalize(state.region); }) || "";
    }

    function render() {
        var matches = filteredBusinesses();
        var shown = matches.slice(0, state.limit);
        grid.innerHTML = shown.map(cardMarkup).join("");
        resultCount.textContent = matches.length + (matches.length === 1 ? " printer matches" : " printers match");
        emptyState.hidden = matches.length > 0;
        moreButton.hidden = matches.length <= state.limit;
        moreButton.textContent = "Show more printers (" + Math.min(state.limit, matches.length) + " of " + matches.length + ")";
        document.querySelector("[data-pn-stat-businesses]").textContent = state.businesses.length;
        document.querySelector("[data-pn-stat-towns]").textContent = new Set(state.businesses.map(function (item) { return normalize(item.town); })).size;
    }

    function resetPagination() { state.limit = 9; }

    townList.addEventListener("click", function (event) {
        var button = event.target.closest("[data-town]");
        if (!button) return;
        state.town = button.getAttribute("data-town") || "";
        resetPagination();
        renderTownFilters();
        render();
        updateUrl();
    });

    searchInput.addEventListener("input", function () {
        state.query = searchInput.value.trim();
        resetPagination();
        render();
        updateUrl();
    });

    regionSelect.addEventListener("change", function () {
        state.region = regionSelect.value;
        resetPagination();
        renderTownFilters();
        render();
        updateUrl();
    });

    document.querySelector("[data-pn-reset]").addEventListener("click", function () {
        state.town = "";
        state.region = "";
        state.query = "";
        searchInput.value = "";
        resetPagination();
        renderTownFilters();
        render();
        updateUrl();
        searchInput.focus();
    });

    moreButton.addEventListener("click", function () {
        state.limit += 9;
        render();
    });

    var params = new URLSearchParams(window.location.search);
    state.town = params.get("town") || "";
    state.region = params.get("region") || "";
    state.query = params.get("q") || "";
    searchInput.value = state.query;

    var embedded = document.getElementById("pn-directory-data");
    var directory = embedded ? Promise.resolve().then(function () { return JSON.parse(embedded.textContent); }) : fetch("businesses.json", { credentials: "same-origin" })
        .then(function (response) {
            if (!response.ok) throw new Error("Directory data could not be loaded.");
            return response.json();
        });
    directory
        .then(function (data) {
            state.businesses = (data.businesses || []).filter(function (business) { return business.published !== false; });
            window.PRINT_NETWORK_BUSINESSES = state.businesses;
            var towns = state.businesses.map(function (business) { return business.town; });
            if (state.town && !towns.some(function (town) { return normalize(town) === normalize(state.town); })) state.town = "";
            var regions = state.businesses.map(function (business) { return business.region; }).filter(Boolean);
            if (state.region && !regions.some(function (region) { return normalize(region) === normalize(state.region); })) state.region = "";
            renderTownFilters();
            render();
        })
        .catch(function () {
            resultCount.textContent = "The directory could not be loaded. Please refresh or try again later.";
            grid.innerHTML = "";
        });
}());