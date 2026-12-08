(function ($) {
    "use strict";
    
    // Sticky Navbar
    $(window).scroll(function () {
        if ($(this).scrollTop() > 100) {
            $('#nav').addClass('nav-sticky');
        } else {
            $('#nav').removeClass('nav-sticky');
        }
    });
    
    
    // Dropdown on mouse hover
    $(document).ready(function () {
        function toggleNavbarMethod() {
            if ($(window).width() > 768) {
                $('.navbar .dropdown').on('mouseover', function () {
                    $('.dropdown-toggle', this).trigger('click');
                }).on('mouseout', function () {
                    $('.dropdown-toggle', this).trigger('click').blur();
                });
            } else {
                $('.navbar .dropdown').off('mouseover').off('mouseout');
            }
        }
        toggleNavbarMethod();
        $(window).resize(toggleNavbarMethod);
    });
    
    
    // Back to top button
    $(window).scroll(function () {
        if ($(this).scrollTop() > 100) {
            $('.back-to-top').fadeIn('slow');
        } else {
            $('.back-to-top').fadeOut('slow');
        }
    });
    $('.back-to-top').click(function () {
        $('html, body').animate({scrollTop: 0}, 1500, 'easeInOutExpo');
        return false;
    });


    // Skills section
    if ($.fn.waypoint && $('.skills').length) {
        $('.skills').waypoint(function () {
            $('.progress .progress-bar').each(function () {
                $(this).css("width", $(this).attr("aria-valuenow") + '%');
            });
        }, {offset: '80%'});
    }
    

    // jQuery counterUp
    if ($.fn.counterUp) {
        $('[data-toggle="counter-up"]').counterUp({
            delay: 10,
            time: 1000
        });
    }
    

    // Clients carousel
    if ($.fn.owlCarousel) {
        $(".clients-carousel").owlCarousel({
            autoplay: true,
            dots: true,
            loop: true,
            responsive: { 0: {items: 2}, 768: {items: 4}, 900: {items: 6} }
        });
    

    // Testimonials carousel
        $(".testimonials-carousel").owlCarousel({
            autoplay: true,
            dots: true,
            loop: true,
            responsive: { 0: {items: 1}, 576: {items: 2}, 768: {items: 3}, 992: {items: 4} }
        });
    }
  
})(jQuery);

(function () {
    "use strict";

    function addPrintNetworkLinks() {
        var networkPath = "/print-network/";
        var navbar = document.querySelector(".navbar-nav");
        var footerList = document.querySelector(".footer .footer-links ul, .footer-links ul");

        function isNetworkLink(link) {
            try {
                return new URL(link.href, window.location.href).pathname.replace(/index\.html$/, "").replace(/\/$/, "") === "/print-network";
            } catch (error) {
                return false;
            }
        }

        if (navbar && !Array.from(navbar.querySelectorAll("a")).some(isNetworkLink)) {
            var navLink = document.createElement("a");
            navLink.href = networkPath;
            navLink.className = "nav-item nav-link pn-site-link";
            navLink.textContent = "Print Network";
            if (window.location.pathname.indexOf("/print-network") === 0) {
                navLink.classList.add("active");
                navLink.setAttribute("aria-current", "page");
            }
            var cta = navbar.querySelector(".nav-link--cta");
            navbar.insertBefore(navLink, cta || null);
        }

        if (footerList && !Array.from(footerList.querySelectorAll("a")).some(isNetworkLink)) {
            var item = document.createElement("li");
            var icon = document.createElement("i");
            icon.className = "ion-ios-arrow-forward";
            icon.setAttribute("aria-hidden", "true");
            var footerLink = document.createElement("a");
            footerLink.href = networkPath;
            footerLink.textContent = "Print Network";
            item.appendChild(icon);
            item.appendChild(document.createTextNode(" "));
            item.appendChild(footerLink);
            footerList.appendChild(item);
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", addPrintNetworkLinks);
    } else {
        addPrintNetworkLinks();
    }

    var form = document.querySelector("[data-whatsapp-contact]");
    if (!form) return;

    form.addEventListener("submit", function (event) {
        event.preventDefault();
        var data = new FormData(form);
        var message = [
            "Hello Eyiyce Studios,",
            "",
            "I am sending an enquiry from your website.",
            "",
            "Name: " + (data.get("name") || "Not provided"),
            "Email: " + (data.get("email") || "Not provided"),
            "Subject: " + (data.get("subject") || "General enquiry"),
            "Project details: " + (data.get("message") || "Not provided"),
            "",
            "Please reply with the recommended service, indicative price, timeline and next steps. Thank you."
        ].join("\n");
        var url = "https://wa.me/237673455986?text=" + encodeURIComponent(message);
        var opened = window.open(url, "_blank");
        if (opened) opened.opener = null;
        else window.location.href = url;
    });
}());

