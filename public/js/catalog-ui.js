(function () {
    "use strict";

    var catalog = window.EYIYCE_CATALOG;
    if (!catalog) return;

    var state = {
        category: "all",
        query: "",
        limit: 12,
        selected: new Set()
    };

    try {
        var saved = JSON.parse(localStorage.getItem("eyiyce_quote_selection") || "[]");
        saved.forEach(function (id) {
            if (catalog.items.some(function (item) { return item.id === id; })) state.selected.add(id);
        });
    } catch (error) {
        state.selected = new Set();
    }

    function escapeHtml(value) {
        return String(value || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    function money(amount) {
        return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(amount).replace(/,/g, " ");
    }

    function priceText(item) {
        var suffix = item.billing && item.billing !== "one-off" ? " / " + item.billing : "";
        return item.pricePrefix + " " + money(item.price) + " " + catalog.currency + suffix;
    }

    function compactPrice(item) {
        var suffix = item.billing === "month" || item.billing === "month minimum" ? "/mo" : "";
        return money(item.price) + " " + catalog.currency + suffix;
    }

    function itemById(id) {
        return catalog.items.find(function (item) { return item.id === id; });
    }

    function directMessage(item) {
        return [
            "Hello Eyiyce Studios,",
            "",
            "I am interested in this service:",
            "• " + item.id + " — " + item.name,
            "• Indicative price: " + priceText(item),
            "• Typical delivery: " + item.turnaround,
            "• Included: " + item.includes.join("; "),
            "",
            "Please confirm the final scope, price, timeline and payment terms for my project."
        ].join("\n");
    }

    function whatsappUrl(message) {
        return "https://wa.me/" + catalog.whatsapp + "?text=" + encodeURIComponent(message);
    }

    function catalogListing(item) {
        return [
            "*EYIYCE STUDIOS — " + item.id + "*",
            "*" + item.name + "*",
            "",
            item.summary,
            "",
            "*Price:* " + priceText(item),
            "*Includes:* " + item.includes.join(" • "),
            "*Delivery:* " + item.turnaround,
            "*Best for:* " + item.bestFor,
            "",
            item.note,
            "",
            "Full details: https://eyiycestudios.com/" + item.detailUrl,
            "Order / request a quote: https://wa.me/" + catalog.whatsapp
        ].join("\n");
    }

    function cardMarkup(item, catalogueMode) {
        var category = catalog.categories[item.category];
        var imageSource = catalogueMode ? item.whatsappImage : item.webImage;
        var imageAlt = catalogueMode ? item.name + " WhatsApp catalogue card" : item.name + " pricing banner";
        var imageWidth = catalogueMode ? "1080" : "1200";
        var imageHeight = catalogueMode ? "1080" : "675";
        var includeList = item.includes.map(function (entry) {
            return "<li><i class=\"ion-md-checkmark\" aria-hidden=\"true\"></i><span>" + escapeHtml(entry) + "</span></li>";
        }).join("");
        var selected = state.selected.has(item.id);
        var badge = item.featured ? "<span class=\"catalog-card__badge\">Popular</span>" : "";
        var copyButton = catalogueMode ? "<button class=\"catalog-btn catalog-btn--ghost\" type=\"button\" data-copy-service=\"" + escapeHtml(item.id) + "\"><i class=\"ion-md-copy\" aria-hidden=\"true\"></i> Copy listing</button>" : "";

        return "<article class=\"catalog-card" + (item.featured ? " catalog-card--featured" : "") + (catalogueMode ? " catalog-card--catalogue" : "") + "\" data-service-card=\"" + escapeHtml(item.id) + "\">" +
            "<div class=\"catalog-card__image\">" +
                "<img src=\"" + escapeHtml(imageSource) + "\" alt=\"" + escapeHtml(imageAlt) + "\" loading=\"lazy\" width=\"" + imageWidth + "\" height=\"" + imageHeight + "\">" +
                "<span class=\"catalog-card__category\"><i class=\"" + escapeHtml(category.icon) + "\" aria-hidden=\"true\"></i> " + escapeHtml(category.shortLabel) + "</span>" + badge +
            "</div>" +
            "<div class=\"catalog-card__body\">" +
                "<div class=\"catalog-card__topline\"><span>" + escapeHtml(item.id) + "</span><span>" + escapeHtml(item.turnaround) + "</span></div>" +
                "<h3>" + escapeHtml(item.name) + "</h3>" +
                "<p class=\"catalog-card__summary\">" + escapeHtml(item.summary) + "</p>" +
                "<div class=\"catalog-card__price\"><small>" + escapeHtml(item.pricePrefix) + "</small><strong>" + money(item.price) + " <span>FCFA</span></strong><em>" + escapeHtml(item.billing) + "</em></div>" +
                "<p class=\"catalog-card__best\"><strong>Best for:</strong> " + escapeHtml(item.bestFor) + "</p>" +
                "<details class=\"catalog-card__details\"><summary>See exactly what is included</summary><ul>" + includeList + "</ul><p><strong>Pricing note:</strong> " + escapeHtml(item.note) + "</p></details>" +
                "<div class=\"catalog-card__actions\">" +
                    "<a class=\"catalog-btn catalog-btn--details\" href=\"" + escapeHtml(item.detailUrl) + "\"><i class=\"ion-md-open\" aria-hidden=\"true\"></i> Full details</a>" +
                    "<button class=\"catalog-btn catalog-btn--select" + (selected ? " is-selected" : "") + "\" type=\"button\" data-add-service=\"" + escapeHtml(item.id) + "\" aria-pressed=\"" + selected + "\"><i class=\"" + (selected ? "ion-md-checkmark-circle" : "ion-md-add-circle-outline") + "\" aria-hidden=\"true\"></i> " + (selected ? "Added" : "Add to enquiry") + "</button>" +
                    "<a class=\"catalog-btn catalog-btn--whatsapp\" href=\"" + escapeHtml(whatsappUrl(directMessage(item))) + "\" target=\"_blank\" rel=\"noopener\"><i class=\"ion-logo-whatsapp\" aria-hidden=\"true\"></i> Ask now</a>" +
                    "<button class=\"catalog-btn catalog-cart-add\" type=\"button\" data-cart-add=\"" + escapeHtml(item.id) + "\">Add to cart</button>" +
                    copyButton +
                "</div>" +
            "</div>" +
        "</article>";
    }

    function matches(item) {
        if (state.category !== "all" && item.category !== state.category) return false;
        if (!state.query) return true;
        var haystack = [item.id, item.name, item.summary, item.bestFor, item.includes.join(" "), catalog.categories[item.category].label].join(" ").toLowerCase();
        return haystack.indexOf(state.query) !== -1;
    }

    function renderFilters() {
        document.querySelectorAll("[data-catalog-filters]").forEach(function (container) {
            var allButton = "<button type=\"button\" class=\"catalog-filter is-active\" data-category=\"all\" aria-pressed=\"true\">All <span>" + catalog.items.length + "</span></button>";
            var categoryButtons = Object.keys(catalog.categories).map(function (key) {
                var count = catalog.items.filter(function (item) { return item.category === key; }).length;
                return "<button type=\"button\" class=\"catalog-filter\" data-category=\"" + key + "\" aria-pressed=\"false\"><i class=\"" + catalog.categories[key].icon + "\" aria-hidden=\"true\"></i> " + escapeHtml(catalog.categories[key].shortLabel) + " <span>" + count + "</span></button>";
            }).join("");
            container.innerHTML = allButton + categoryButtons;
        });
    }

    function renderGrids() {
        var filtered = catalog.items.filter(matches);
        document.querySelectorAll("[data-catalog-grid]").forEach(function (grid) {
            var catalogueMode = grid.getAttribute("data-catalog-mode") === "whatsapp";
            var shown = filtered.slice(0, state.limit);
            grid.innerHTML = shown.map(function (item) { return cardMarkup(item, catalogueMode); }).join("");
            if (!shown.length) {
                grid.innerHTML = "<div class=\"catalog-empty\"><i class=\"ion-md-search\" aria-hidden=\"true\"></i><h3>No exact match yet</h3><p>Try another term or choose All. You can also send a custom request on WhatsApp.</p></div>";
            }
        });

        document.querySelectorAll("[data-visible-count]").forEach(function (node) {
            node.textContent = filtered.length + (filtered.length === 1 ? " offer" : " offers");
        });

        document.querySelectorAll("[data-load-more]").forEach(function (button) {
            var remaining = Math.max(filtered.length - state.limit, 0);
            button.hidden = remaining === 0;
            button.innerHTML = remaining ? "Show more offers <span>(" + remaining + " remaining)</span>" : "";
        });

        syncSelectedButtons();
    }

    function saveSelection() {
        try {
            localStorage.setItem("eyiyce_quote_selection", JSON.stringify(Array.from(state.selected)));
        } catch (error) {
            // Selection still works for the current page when storage is unavailable.
        }
    }

    function selectedItems() {
        return Array.from(state.selected).map(itemById).filter(Boolean);
    }

    function totals() {
        return selectedItems().reduce(function (result, item) {
            if (item.billing === "month" || item.billing === "month minimum") result.monthly += item.price;
            else result.oneOff += item.price;
            return result;
        }, { oneOff: 0, monthly: 0 });
    }

    function syncSelectedButtons() {
        document.querySelectorAll("[data-add-service]").forEach(function (button) {
            var selected = state.selected.has(button.getAttribute("data-add-service"));
            button.classList.toggle("is-selected", selected);
            button.setAttribute("aria-pressed", String(selected));
            button.innerHTML = "<i class=\"" + (selected ? "ion-md-checkmark-circle" : "ion-md-add-circle-outline") + "\" aria-hidden=\"true\"></i> " + (selected ? "Added" : "Add to enquiry");
        });
    }

    function renderSelection() {
        var chosen = selectedItems();
        var sum = totals();

        document.querySelectorAll("[data-quote-count]").forEach(function (node) {
            node.textContent = chosen.length;
        });

        document.querySelectorAll("[data-quote-total]").forEach(function (node) {
            if (!chosen.length) node.textContent = "No services selected";
            else {
                var parts = [];
                if (sum.oneOff) parts.push(money(sum.oneOff) + " FCFA indicative");
                if (sum.monthly) parts.push(money(sum.monthly) + " FCFA/month");
                node.textContent = parts.join(" + ");
            }
        });

        document.querySelectorAll("[data-quote-selected]").forEach(function (container) {
            if (!chosen.length) {
                container.innerHTML = "<div class=\"quote-empty\"><i class=\"ion-md-add-circle-outline\" aria-hidden=\"true\"></i><p>Add one or more offers from the catalogue above. Your choices will appear here.</p></div>";
                return;
            }
            container.innerHTML = chosen.map(function (item) {
                return "<div class=\"quote-line\"><div><strong>" + escapeHtml(item.name) + "</strong><span>" + escapeHtml(item.id) + " · " + escapeHtml(compactPrice(item)) + "</span></div><button type=\"button\" data-remove-service=\"" + escapeHtml(item.id) + "\" aria-label=\"Remove " + escapeHtml(item.name) + "\"><i class=\"ion-md-close\" aria-hidden=\"true\"></i></button></div>";
            }).join("");
        });

        document.querySelectorAll("[data-clear-selection]").forEach(function (button) {
            button.hidden = !chosen.length;
        });

        syncSelectedButtons();
        saveSelection();
    }

    function copyText(text, button) {
        function success() {
            var original = button.innerHTML;
            button.innerHTML = "<i class=\"ion-md-checkmark\" aria-hidden=\"true\"></i> Copied";
            button.classList.add("is-copied");
            window.setTimeout(function () {
                button.innerHTML = original;
                button.classList.remove("is-copied");
            }, 1800);
        }

        function legacyCopy() {
            var area = document.createElement("textarea");
            area.value = text;
            area.setAttribute("readonly", "");
            area.style.position = "fixed";
            area.style.opacity = "0";
            document.body.appendChild(area);
            area.select();
            document.execCommand("copy");
            document.body.removeChild(area);
            success();
        }

        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(success).catch(legacyCopy);
            return;
        }

        legacyCopy();
    }

    function quoteMessage(form) {
        var data = new FormData(form);
        var chosen = selectedItems();
        var sum = totals();
        var lines = [
            "Hello Eyiyce Studios,",
            "",
            "I would like a detailed quotation.",
            "",
            "*CLIENT DETAILS*",
            "Name: " + (data.get("name") || "Not provided"),
            "Business: " + (data.get("business") || "Not provided"),
            "City / country: " + (data.get("location") || "Not provided"),
            "Phone: " + (data.get("phone") || "This WhatsApp number"),
            "",
            "*SERVICES SELECTED*"
        ];

        chosen.forEach(function (item) {
            lines.push("• " + item.id + " — " + item.name + " (" + compactPrice(item) + ")");
        });

        lines.push("");
        lines.push("*INDICATIVE TOTALS*");
        if (sum.oneOff) lines.push("One-off / unit-based items: " + money(sum.oneOff) + " FCFA");
        if (sum.monthly) lines.push("Monthly items: " + money(sum.monthly) + " FCFA/month");
        lines.push("Final price: To be confirmed after scope review");
        lines.push("");
        lines.push("*PROJECT DETAILS*");
        lines.push("Budget: " + (data.get("budget") || "Not provided"));
        lines.push("Preferred start: " + (data.get("timeline") || "Not provided"));
        lines.push("Language: " + (data.get("language") || "English"));
        lines.push("Notes: " + (data.get("notes") || "None"));
        lines.push("");
        lines.push("Please confirm the recommended scope, final quotation, timeline, required inputs and payment schedule. Thank you.");
        return lines.join("\n");
    }

    function bindEvents() {
        document.addEventListener("click", function (event) {
            var filter = event.target.closest("[data-category]");
            if (filter) {
                state.category = filter.getAttribute("data-category");
                state.limit = 12;
                document.querySelectorAll("[data-category]").forEach(function (button) {
                    var active = button.getAttribute("data-category") === state.category;
                    button.classList.toggle("is-active", active);
                    button.setAttribute("aria-pressed", String(active));
                });
                renderGrids();
                return;
            }

            var add = event.target.closest("[data-add-service]");
            if (add) {
                var addId = add.getAttribute("data-add-service");
                if (state.selected.has(addId)) state.selected.delete(addId);
                else state.selected.add(addId);
                renderSelection();
                return;
            }

            var remove = event.target.closest("[data-remove-service]");
            if (remove) {
                state.selected.delete(remove.getAttribute("data-remove-service"));
                renderSelection();
                return;
            }

            var copy = event.target.closest("[data-copy-service]");
            if (copy) {
                var copiedItem = itemById(copy.getAttribute("data-copy-service"));
                if (copiedItem) copyText(catalogListing(copiedItem), copy);
                return;
            }

            var clear = event.target.closest("[data-clear-selection]");
            if (clear) {
                state.selected.clear();
                renderSelection();
                return;
            }

            var load = event.target.closest("[data-load-more]");
            if (load) {
                state.limit += 12;
                renderGrids();
            }
        });

        document.querySelectorAll("[data-catalog-search]").forEach(function (input) {
            input.addEventListener("input", function () {
                state.query = input.value.trim().toLowerCase();
                state.limit = 12;
                renderGrids();
            });
        });

        document.querySelectorAll("[data-quote-form]").forEach(function (form) {
            form.addEventListener("submit", function (event) {
                event.preventDefault();
                if (!state.selected.size) {
                    var grid = document.querySelector("[data-catalog-grid]");
                    if (grid) grid.scrollIntoView({ behavior: "smooth", block: "start" });
                    window.alert("Please add at least one service or package to your enquiry first.");
                    return;
                }
                var url = whatsappUrl(quoteMessage(form));
                var opened = window.open(url, "_blank");
                if (opened) opened.opener = null;
                else window.location.href = url;
            });
        });

        document.querySelectorAll("[data-scroll-quote]").forEach(function (button) {
            button.addEventListener("click", function () {
                var quote = document.getElementById("quote-builder");
                if (quote) quote.scrollIntoView({ behavior: "smooth", block: "start" });
            });
        });
    }

    function applyUrlState() {
        var params = new URLSearchParams(window.location.search);
        var category = params.get("category");
        var serviceId = params.get("service");
        if (category && (category === "all" || catalog.categories[category])) state.category = category;
        if (serviceId && itemById(serviceId)) state.selected.add(serviceId);
    }

    function initialise() {
        applyUrlState();
        renderFilters();
        renderGrids();
        renderSelection();
        bindEvents();

        document.querySelectorAll("[data-catalog-total]").forEach(function (node) {
            node.textContent = catalog.items.length;
        });
        document.querySelectorAll("[data-catalog-updated]").forEach(function (node) {
            node.textContent = catalog.updated;
        });
        document.querySelectorAll("[data-general-pricing-note]").forEach(function (node) {
            node.textContent = catalog.generalNote;
        });

        if (state.category !== "all") {
            document.querySelectorAll("[data-category]").forEach(function (button) {
                var active = button.getAttribute("data-category") === state.category;
                button.classList.toggle("is-active", active);
                button.setAttribute("aria-pressed", String(active));
            });
            renderGrids();
        }
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initialise);
    else initialise();
}());
