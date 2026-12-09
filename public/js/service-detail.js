(function () {
    "use strict";

    function value(form, name, fallback) {
        var field = form.elements[name];
        return field && field.value.trim() ? field.value.trim() : fallback;
    }

    function enquiryMessage(form) {
        var data = form.dataset;
        return [
            "Hello Eyiyce Studios,",
            "",
            "I would like a detailed quotation for:",
            "• Service: " + data.serviceCode + " — " + data.serviceName,
            "• Published starting price: " + data.servicePrice,
            "• Typical delivery: " + data.serviceDelivery,
            "• Service page: " + window.location.href.split("#")[0],
            "",
            "CLIENT DETAILS",
            "Name: " + value(form, "name", "Not provided"),
            "Business / organisation: " + value(form, "business", "Not provided"),
            "City / country: " + value(form, "location", "Not provided"),
            "Phone: " + value(form, "phone", "This WhatsApp number"),
            "",
            "PROJECT DETAILS",
            "Budget: " + value(form, "budget", "Not provided"),
            "Preferred start: " + value(form, "timeline", "Not provided"),
            "Details: " + value(form, "notes", "No additional notes"),
            "",
            "Please confirm the recommended scope, final price, required inputs, timeline and payment schedule. Thank you."
        ].join("\n");
    }

    document.querySelectorAll("[data-service-enquiry]").forEach(function (form) {
        form.addEventListener("submit", function (event) {
            event.preventDefault();
            if (!form.reportValidity()) return;
            var phone = form.dataset.whatsapp || "237673455986";
            var url = "https://wa.me/" + phone + "?text=" + encodeURIComponent(enquiryMessage(form));
            var opened = window.open(url, "_blank");
            if (opened) opened.opener = null;
            else window.location.href = url;
        });
    });
}());
