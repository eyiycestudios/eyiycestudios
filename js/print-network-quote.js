(function () {
    "use strict";

    var dialog = document.querySelector("[data-pn-dialog]");
    if (!dialog) return;

    var form = dialog.querySelector("[data-pn-quote-form]");
    var status = dialog.querySelector("[data-pn-form-status]");
    var followup = dialog.querySelector("[data-pn-followup]");
    var submit = form.querySelector('button[type="submit"]');
    var currentBusiness = window.PRINT_NETWORK_PROFILE || null;
    var busy = false;

    function escapeHtml(value) {
        return String(value == null ? "" : value).replace(/[&<>"']/g, function (character) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character];
        });
    }

    function setStatus(message, isError) {
        status.textContent = message;
        status.classList.toggle("is-error", Boolean(isError));
    }

    function openFor(business) {
        if (!business) return;
        currentBusiness = business;
        form.reset();
        followup.hidden = true;
        followup.innerHTML = "";
        submit.disabled = false;
        setStatus("", false);
        dialog.querySelector("[data-pn-dialog-business]").textContent = business.name + " · " + business.town;
        if (!dialog.open) dialog.showModal();
        form.elements.name.focus();
    }

    document.addEventListener("click", function (event) {
        var cardButton = event.target.closest("[data-pn-quote]");
        if (cardButton) {
            var records = window.PRINT_NETWORK_BUSINESSES || [];
            openFor(records.find(function (record) { return record.id === cardButton.getAttribute("data-pn-quote"); }));
            return;
        }
        var profileButton = event.target.closest("[data-pn-profile-quote]");
        if (profileButton) openFor(window.PRINT_NETWORK_PROFILE);
    });

    dialog.querySelector("[data-pn-dialog-close]").addEventListener("click", function () { dialog.close(); });
    dialog.addEventListener("click", function (event) { if (event.target === dialog) dialog.close(); });

    function customerNumber(value) {
        var trimmed = String(value || "").trim();
        if (!trimmed.startsWith("+")) return null;
        var digits = trimmed.replace(/\D/g, "");
        return digits.length >= 8 && digits.length <= 15 && digits.charAt(0) !== "0" ? digits : null;
    }

    function makeReference() {
        var suffix = window.crypto && typeof window.crypto.randomUUID === "function"
            ? window.crypto.randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase()
            : (Date.now().toString(36) + Math.random().toString(36).slice(2, 8)).toUpperCase();
        return "EYS-" + suffix;
    }

    function doualaTimestamp() {
        return new Intl.DateTimeFormat("en-GB", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: "Africa/Douala"
        }).format(new Date()) + " (Africa/Douala)";
    }

    function prepareMessage(customer, reference) {
        var lines = [
            "Hello, I found your business on the EyiyceSTUDIOS Print Network.",
            "My name is " + customer.name + ". I would like a quotation for " + customer.requirement + ". My location is " + customer.customerTown + "."
        ];
        if (customer.quantity) lines.push("Quantity: " + customer.quantity);
        if (customer.deadline) lines.push("Preferred completion date: " + customer.deadline);
        if (customer.instructions) lines.push("Additional details: " + customer.instructions);
        lines.push("Enquiry reference: " + reference);
        return lines.join("\n\n");
    }

    function followupContent(business, whatsappUrl) {
        if (whatsappUrl) {
            return '<p>Your enquiry has been submitted. Continue to WhatsApp to review and send your message to the printer. Any edits in WhatsApp will not change the enquiry submission.</p><a class="pn-followup-action" data-pn-continue-whatsapp href="' + escapeHtml(whatsappUrl) + '" target="_blank" rel="noopener"><i class="ion-logo-whatsapp" aria-hidden="true"></i> Continue to WhatsApp</a>';
        }
        var phoneLinks = (business.phones || []).map(function (phone) {
            var href = "tel:" + String(phone).replace(/[^\d+]/g, "");
            return '<a class="pn-followup-action" href="' + escapeHtml(href) + '"><i class="ion-md-call" aria-hidden="true"></i> Call ' + escapeHtml(phone) + "</a>";
        }).join("");
        return '<p>Your enquiry has been submitted. This listing has no confirmed WhatsApp number. Contact the printer using its published phone number and confirm current details directly.</p>' + phoneLinks;
    }

    function failureContent(business, whatsappUrl, emailSubject, emailBody) {
        var actions = '<a class="pn-followup-action" href="mailto:eyiycestudios@gmail.com?subject=' + encodeURIComponent(emailSubject) + '&body=' + encodeURIComponent(emailBody) + '"><i class="ion-md-mail" aria-hidden="true"></i> Email Eyiyce Studios</a>';
        if (whatsappUrl) {
            actions += '<a class="pn-followup-action" href="' + escapeHtml(whatsappUrl) + '" target="_blank" rel="noopener"><i class="ion-logo-whatsapp" aria-hidden="true"></i> Continue to WhatsApp</a>';
        } else {
            actions += (business.phones || []).map(function (phone) {
                var href = "tel:" + String(phone).replace(/[^\d+]/g, "");
                return '<a class="pn-followup-action" href="' + escapeHtml(href) + '"><i class="ion-md-call" aria-hidden="true"></i> Call ' + escapeHtml(phone) + "</a>";
            }).join("");
        }
        return "<p>You can still contact Eyiyce Studios by email or reach the printer directly.</p>" + actions;
    }

    form.addEventListener("submit", async function (event) {
        event.preventDefault();
        if (busy || !currentBusiness || !form.reportValidity()) return;

        var values = Object.fromEntries(new FormData(form));
        var customerPhoneDigits = customerNumber(values.customerPhone);
        if (!customerPhoneDigits) {
            setStatus("Enter a valid WhatsApp number with its country code, beginning with +.", true);
            form.elements.customerPhone.focus();
            return;
        }
        if (values._honey) return;

        var reference = makeReference();
        var submittedAt = doualaTimestamp();
        var preparedMessage = prepareMessage(values, reference);
        var printerPhones = (currentBusiness.phones || []).join("; ") || "Not publicly listed";
        var whatsappLink = "https://wa.me/" + customerPhoneDigits;
        var printerWhatsApp = currentBusiness.whatsapp
            ? "https://wa.me/" + String(currentBusiness.whatsapp).replace(/\D/g, "") + "?text=" + encodeURIComponent(preparedMessage)
            : "";
        var emailSubject = "Print Network Enquiry — " + currentBusiness.name + " — " + values.customerTown + " — " + reference;
        var emailBody = [
            "Enquiry reference: " + reference,
            "Submitted: " + submittedAt,
            "",
            "Customer name: " + values.name,
            "Customer WhatsApp (user-provided, not independently verified): " + values.customerPhone,
            "Contact customer on WhatsApp: " + whatsappLink,
            "Customer town: " + values.customerTown,
            "",
            "Selected printer: " + currentBusiness.name,
            "Printer town: " + currentBusiness.town,
            "Printer phone: " + printerPhones,
            "Printer profile: https://eyiycestudios.com/print-network/" + currentBusiness.slug + "/",
            "",
            "Printing requirement: " + values.requirement,
            "Quantity: " + (values.quantity || "Not supplied"),
            "Preferred completion date: " + (values.deadline || "Not supplied"),
            "Additional instructions: " + (values.instructions || "Not supplied"),
            "",
            "Prepared WhatsApp message:",
            preparedMessage
        ].join("\n");

        var payload = {
            name: values.name,
            _subject: emailSubject,
            _template: "table",
            _honey: "",
            reference: reference,
            submitted_at: submittedAt,
            customer_name: values.name,
            customer_whatsapp_user_provided: values.customerPhone,
            customer_whatsapp_link: whatsappLink,
            customer_town: values.customerTown,
            printer_name: currentBusiness.name,
            printer_town: currentBusiness.town,
            printer_phone: printerPhones,
            printer_profile_url: "https://eyiycestudios.com/print-network/" + currentBusiness.slug + "/",
            printing_requirement: values.requirement,
            quantity: values.quantity || "Not supplied",
            preferred_completion_date: values.deadline || "Not supplied",
            additional_instructions: values.instructions || "Not supplied",
            prepared_whatsapp_message: preparedMessage,
            enquiry_details: emailBody
        };
        var netlifyPayload = Object.assign({}, payload, {
            "form-name": "print-network-enquiry"
        });
        delete netlifyPayload._subject;
        delete netlifyPayload._template;

        var whatsappWindow = printerWhatsApp ? window.open("about:blank", "_blank") : null;
        if (whatsappWindow) whatsappWindow.opener = null;
        busy = true;
        submit.disabled = true;
        followup.hidden = true;
        setStatus("Sending your enquiry…", false);
        var controller = new AbortController();
        var timeout = window.setTimeout(function () { controller.abort(); }, 15000);

        try {
            var response = await fetch("/", {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: new URLSearchParams(netlifyPayload).toString(),
            signal: controller.signal
            });
            if (!response.ok) {
                throw new Error("Enquiry submission failed: HTTP " + response.status);
            }
            setStatus("Your enquiry has been submitted. Continue to WhatsApp to review and send your message to the printer.", false);
            followup.innerHTML = followupContent(currentBusiness, printerWhatsApp);
            followup.hidden = false;
            if (whatsappWindow) whatsappWindow.location.href = printerWhatsApp;
        } catch (error) {
            if (whatsappWindow) whatsappWindow.close();
            console.warn("Print Network email relay failed:", error.message);
            setStatus("We couldn't email your enquiry just now. You can still choose another way to contact us.", true);
            followup.innerHTML = failureContent(currentBusiness, printerWhatsApp, emailSubject, emailBody);
            followup.hidden = false;
        } finally {
            window.clearTimeout(timeout);
            busy = false;
            submit.disabled = false;
        }
    });
}());
