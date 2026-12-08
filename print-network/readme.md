# Print Network Maintenance

## Add or update a business

1. Edit `businesses.json` and add a record to `businesses` with a stable unique `id` and `slug`.
2. Keep unknown fields `null` or empty. Preserve public telephone text exactly as found; add a `whatsapp` value only when a source explicitly confirms that number is used for WhatsApp.
3. Use original factual summaries. Include only services and contact details supported by the linked `sources`. Set `checkedOnline` to the date actually checked, keep `partner` separate from verification, and record unresolved conflicts in `internalNotes`.
4. For a genuine, separately located branch, add a separate record and location-specific slug. Otherwise merge duplicate source references into the existing business record.
5. To unpublish a record without deleting its research history, set `published` to `false`. The directory and profile generator omit unpublished entries.
6. From the repository root, run `node scripts/generate-print-network.mjs`. The script idempotently merges `businesslist-dossier-import.json`, regenerates one static profile at `print-network/<slug>/index.html` per published record, and updates `sitemap-print-network.xml`. Edit the import dossier when correcting those source records; do not append duplicate imports directly to `businesses.json`.
7. Deploy the updated data, generated profile folders, CSS/JS and sitemap together. Check the directory and at least one profile directly on the deployed host.

## Static routing

The directory URL is `/print-network/`. Each profile is a folder index, such as `/print-network/multiprint-sa-douala/`, so it works on a conventional static host without rewrite rules. `profile-template.html` is the shared source for generated profiles. Do not edit generated profile HTML directly; update the template or data and rerun the generator.

## Quote enquiries

The quote form submits through Netlify Forms under the name `print-network-enquiry`. Netlify is configured to email notifications to `eyiycestudios@gmail.com`; the customer then reviews and sends a separate WhatsApp message only when a printer's WhatsApp number is confirmed. An HTTP success response means Netlify accepted the form submission, not proof of Gmail inbox delivery. This static flow does not retain a private enquiry database, provide administrator access, or offer application-managed retry guarantees. Do not describe the WhatsApp draft as sent.

Customer form details are sent to Netlify Forms; do not add them to public files, analytics, or URL parameters. Deploy this source to the configured Netlify site to activate form detection, then submit a test enquiry and verify the notification and inbox receipt separately.

See `coverage-report.md` for the actual published geographic coverage, source/access limitations, and outstanding data review.

## BusinessList dossier import

`businesslist-dossier-import.json` contains the curated BusinessList records and source updates extracted from the supplied 82-entry research dossier. Clear matches to existing printers merge by slug and receive extra source citations/contact strings; grouped source IDs are retained in internal notes. Entries with unestablished locations, conflicting identity/phones, or profiles that do not establish printing capability remain unpublished or are held out of this curated import. Review the coverage report before publishing more.