# Eyiyce Studios — Final Static Website

Deployment-ready static website using only HTML, CSS and JavaScript. No React, npm, database or build step is required on the hosting account.

## Core business site
- `index.html` — main homepage with Silver / Gold / Platinum flagship packages.
- `service.html` — services overview.
- `pricing.html` — detailed Cameroon pricing catalogue.
- `business-growth-packages.html` — Silver / Gold / Platinum comparison.
- `whatsapp-catalog.html` — 72-offer WhatsApp catalogue.
- `services/` — 72 detailed service pages.

## New Training Academy
- `ourtrainingprogram.html` — searchable/filterable catalogue of 30 training programmes.
- `training/` — 30 detailed training pages covering target audience, outcomes, modules, duration, delivery, prerequisites, FAQs and WhatsApp quote/registration.
- Fixed training WhatsApp CTA: +237 673 455 986.
- Training fees are quote-on-request because the supplied Eyiyce business presentation does not define a training price list.

## Rebuilt Clients & Case Studies
- `client.html` — responsive client/case-study showcase.
- Corrected all `img/client-1.png` ... `img/client-15.png` paths.
- Responsive grid preserves image proportions with `object-fit: contain`.
- Client/case-study names are aligned to the supplied Eyiyce Studios business presentation.

## New Oraimo Shop
- `shop.html` — searchable/filterable 30-product catalogue.
- `shop-products/` — 30 detailed product pages with Eyiyce retail pricing, product features/specs, Open Graph/Twitter metadata and direct WhatsApp ordering.
- Customer-facing pages show only Eyiyce Studios retail prices. Supplier/reference prices are intentionally excluded from this deployment package.
- Product image URLs point to product imagery researched online. If a remote image becomes unavailable, the browser page falls back to the Eyiyce Studios logo.
- Oraimo does not publish exact units sold, so products are described as popular/best-seller catalogue selections rather than a verified 1–30 unit-sales ranking.
- Prices and stock should always be confirmed on WhatsApp before payment.

## WhatsApp
Primary customer WhatsApp: `+237 673 455 986` / `237673455986`.

## Deploy on Namecheap/cPanel
1. Upload the deployment ZIP into the domain document root, normally `public_html`.
2. Extract it directly there.
3. Confirm `index.html` is directly inside `public_html` and not one folder deeper.
4. Test `ourtrainingprogram.html`, `client.html`, `shop.html`, and at least one training/product detail page after deployment.
