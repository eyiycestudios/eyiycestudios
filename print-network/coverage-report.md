# Print Network Coverage Report

Checked online: 4 November 2026

## Published coverage

- 65 published business records after merging the curated BusinessList dossier into the original 14 listings.
- 7 towns: Bafoussam, Bamenda, Buea, Douala, Ngaoundéré, Nkongsamba, and Yaoundé.
- 6 regions: Adamawa, Centre, Littoral, North-West, South-West, and West.
- No partner status is asserted. Every record is labelled as a third-party directory listing and is not independently verified by EyiyceSTUDIOS.
- No WhatsApp number was explicitly confirmed in the sources used for these records, so no printer WhatsApp action is published.
- Galleries are omitted. Source profile images were not republished because reuse permissions were not established.

The BusinessList dossier contains 82 source entries, not 82 unique confirmed printers. The import groups 65 entries into candidate records; five additional entries were merged into existing MULTIPRINT SA, Imprimerie Saint Paul, and Smart Touch Design profiles. Twelve source entries remain held for review (see below), accounting for all 82 dossier IDs. This remains incomplete geographic coverage and is not a complete directory of Cameroon printers.

## Regional gaps

No published records currently represent the East, Far North, North, or South regions. The South-West region is represented only by a Buea listing. Towns such as Bertoua, Ebolowa, Garoua, Kribi, Limbe, Maroua, and other source-mentioned towns should not be treated as covered unless a real, sufficiently sourced business record is added.

## Sources and access

All seven starting source pages were accessible during the initial research pass. BusinessList result pages 1–3 and the Imprimerie category were inspected; individual listings and later result pages were not all accessible through the permitted page reader. Some individual listing URLs, including Abohma Printing House & Services and Spike Print Lab, redirected to an advertising endpoint, and pages 4–5 did not return usable listing content. Those entries were not published from the incomplete data.

Go Africa Online printer and digital-printing category pages were accessible. Individual profiles were checked for selected listings, and the directory exposed additional pagination; not every result page or individual profile was reviewed. Maligah's printing search, category results and selected individual records were accessible; the complete 132/219 result sets and all pagination were not reviewed. KmerServices main results and pages 2–3 were accessible, along with selected city pages. Bertoua and Garoua city pages reported no ads at the time checked. The KmerServices city pages for Bamenda and Bafoussam exposed additional named ads, but these were not all individually verified or published.

No CAPTCHA, login, or other technical restriction was bypassed. BusinessList's query result count and some business profile details may be stale; its own “verified” badge is not treated as EyiyceSTUDIOS verification. No phone calls were made. Public social and website URLs are recorded only where supplied by a source; first-party websites/social profiles were not independently reviewed for this initial edition.

## Deduplication and review

Cross-source mentions were consolidated for MULTIPRINT SA, Smart Touch Design, Imprimerie Saint Paul, AJC GRAPHIC SARL, ALPHA Co. Ltd, and Africom where names and locations aligned. Potential duplicates or identity conflicts still requiring review include:

- Ken Mart and Ken Marts are separate Go Africa Online entries in Buea with the same phone number but different addresses. Only Ken Mart is included; confirm whether these are branches or duplicate records.
- Africom appears as Afrique Communication, Africom, and Africom Group across sources. The Yaoundé record is consolidated but needs first-party identity confirmation.
- Multiprint entries show differing numbers across sources. The displayed telephone numbers come from its Go Africa Online profile; verify them directly.
- Smart Touch's public BusinessList number is shown without a country prefix and is preserved as supplied.
- Al-Digital, AT Graphiline and several other records publish phone numbers without country prefixes. No digits were added, and WhatsApp status was not inferred.
- Several source profiles contain old dates, incomplete addresses, or sparse details. See `internalNotes` in `businesses.json` before changing or enriching those records.

BusinessList dossier entries held out of the public directory:

- 003 Sagicam International, 004 ZEPSTRA LTD, and 012 Computix-One: dossier says the retrieved profiles primarily describe IT services; confirm actual print capabilities before listing.
- 005 ATLANTA FORMS PVT LTD, 019 First Color: source address/telephone appear foreign or inconsistent with a Cameroon business location.
- 037 H2TX and 055 Opit Graphics - Siège social: town/location not established; H2TX also shares numbers with Multiprint-related listings.
- 039 Imprimerie PPC - Siège social and 050 IMPRIMERIE PPC: same published phone is associated with Professional Printing Cameroon records and conflicting source towns; resolve whether these are branches or duplicate identities first.
- 063 TOTAL EMPLOI (TH) - Siège social: category listing alone does not establish that the business offers printing to customers.
- 066 DCLIC S.A. and 079 IMPRIMERIE DECLIC: same phone and a name similarity suggest a possible duplicate, but source locations differ; verify identity/branch status.

The public profile labels online checks accurately: no call or quality assessment is implied. Source records support listed services, not current availability or service quality.

## Enquiry and email status

The website remains static HTML/CSS/JavaScript. Quote enquiries now submit as the Netlify form `print-network-enquiry`; Netlify is configured to notify `eyiycestudios@gmail.com`. This does not create a private enquiry database, administrator interface, or application-managed retry queue. The selected printer's WhatsApp draft opens only when the listing contains a confirmed WhatsApp number. A live Netlify submission and Gmail inbox receipt have not been tested or confirmed in this environment.

For durable enquiry tracking, add private server-side storage, server-side validation/idempotency, spam protection and rate limiting, authorized access and retention controls, and a retryable notification queue. Netlify submission acceptance should not be presented as confirmed inbox delivery or as a private saved-enquiry system.