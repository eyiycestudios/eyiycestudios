# VS Code prompt: install the Eyiyce WhatsApp catalogue

Paste the prompt below into VS Code Copilot Chat or another coding assistant while the **root folder of the Eyiyce Studios website is open**.

```text
You are updating my existing static HTML/CSS/JavaScript website for Eyiyce Studios.

Goal: install and verify the complete WhatsApp Business catalogue without breaking the existing site.

Source files supplied with this project:
- whatsapp-catalog.html
- js/service-catalog.js
- js/catalog-ui.js
- css/catalog.css
- catalog/whatsapp-images/ (72 square JPG cards)
- catalog/eyiyce-whatsapp-catalog.txt
- catalog/eyiyce-service-catalog.csv
- catalog/eyiyce-service-catalog.json
- catalog/whatsapp-catalog-contact-sheet.jpg

Important rules:
1. Preserve the exact WhatsApp number 237673455986 everywhere. The display version is +237 673 455 986.
2. Preserve all 72 service IDs, names, approved prices and descriptions from js/service-catalog.js. Do not invent, round, convert or retype prices from images.
3. The WhatsApp catalogue images are exactly 1080 × 1080 JPG (1:1). Their required path is catalog/whatsapp-images/<lowercase-service-id>.jpg, for example catalog/whatsapp-images/web-01.jpg and catalog/whatsapp-images/pkg-web-01.jpg.
4. The website pricing images are a different set: 1200 × 675 WebP (16:9) in img/service-pages/. Never replace one set with the other and never stretch either ratio.
5. Keep the implementation dependency-free apart from the CSS/JS libraries already in this static site. Do not introduce React, npm, a build step or a database.

Work to perform:
A. Inspect the existing folder structure and find the site root containing index.html, pricing.html, css/, js/, img/ and catalog/.
B. Put the supplied files at the exact relative paths listed above. If they already exist, merge carefully and preserve newer approved catalogue data.
C. Ensure whatsapp-catalog.html loads these scripts at the end of body in this order:
   <script src="js/service-catalog.js"></script>
   <script src="js/catalog-ui.js"></script>
D. Ensure whatsapp-catalog.html loads css/catalog.css after the site's main stylesheet.
E. Keep this catalogue grid element exactly available:
   <div class="catalog-grid" data-catalog-grid data-catalog-mode="whatsapp"></div>
   The data-catalog-mode="whatsapp" attribute is required so square catalogue cards are used.
F. In js/catalog-ui.js, confirm WhatsApp-mode cards use item.whatsappImage and normal pricing cards use item.webImage. Images must have width:100%, height:100%, object-fit:cover. Catalogue cards use aspect-ratio:1/1; normal service cards use aspect-ratio:16/9.
G. Keep the filter, search, “Copy listing”, “Add to enquiry”, “Full details” and “Ask now” controls working.
H. Keep the enquiry form client-side. On submit it must open https://wa.me/237673455986?text=... and include the selected service IDs, names, approved starting prices, client name, business, location, budget, preferred start and notes. Do not send data anywhere before the visitor presses Send in WhatsApp.
I. Add a visible “WhatsApp Catalog” navigation link pointing to whatsapp-catalog.html on index.html, service.html and pricing.html if it is missing.
J. Keep accessible alt text, explicit image width/height attributes, lazy loading below the fold, keyboard-usable controls and mobile layouts.

Validation before finishing:
- Start a local static server from the site root.
- Open whatsapp-catalog.html and confirm exactly 72 offers are available.
- Test search and every category filter.
- Confirm at least these images load with HTTP 200: pkg-web-01.jpg, web-01.jpg, soc-01.jpg, brd-01.jpg, biz-01.jpg, ai-01.jpg and prn-01.jpg.
- Confirm the first 12 cards render immediately and “Show more offers” reveals the rest.
- Select at least two services, submit a valid form, and inspect the generated wa.me URL. Confirm the message contains both services and their prices.
- Check all “Full details” links point to existing files under services/.
- Check the browser console for JavaScript errors and fix any found.
- Report the exact files changed and the checks completed. Do not claim success if an image, link or form test fails.
```

## Quick manual check

From the website root, run:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080/whatsapp-catalog.html`. The full deployment ZIP already contains the correct paths; this prompt is mainly for merging the separate WhatsApp pack into another copy of the site.
