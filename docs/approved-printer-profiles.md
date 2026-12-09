# Publish approved printer profiles

An application stays private until a reviewer deliberately promotes selected information. Do not copy an intake export, private contact name/email/phone, applicant notes, database connection details or raw photos into the repository.

1. Check that the requester can represent the business and that the six to ten photos show its work and are cleared for public display. Pick an order. Keep the image files optimized, metadata-free JPEGs (max 230 KiB each and 1400 px per edge). Write descriptive alt text for each photo.
2. Use the operator export tool or add only the approved gallery JPEGs to `content/approved-printer-photos/<slug>/` as `01.jpg`, `02.jpg`, etc. If you use the export tool, review the sanitized manifest before any commit.
3. Add a public record to the array in `content/approved-printers.json`. The approved fields are:

   - `slug`: lowercase, hyphen-separated URL identifier, not already used.
   - `name`, `town`, `region`, `summary`: public listing information.
   - `services`: array of short public service names.
   - `website`: optional public HTTP(S) link, preferably HTTPS.
   - `publicWhatsapp`: optional verified business WhatsApp number in international form (e.g. `+237` followed by the nine-digit mobile number without spaces). Omit it unless the requester opted into publication and you verified this is the right public contact.
   - `photos`: six to ten ordered objects, each containing only `file` (`01.jpg`, `02.jpg`, and so on without gaps) and `alt` (short description of the photo).

4. Run `npm test` and `npm run build` from a clean checkout. Review the profile, directory and sitemap in the deployed preview. The build adds a gallery, related listings from the same town, and the approved WhatsApp link when present.
5. Keep generated profiles and copies of photos out of the release commit: commit the approved registry and approved input images, and let the deploy build recreate the output. For a withdrawal, remove the record and images from the inputs and redeploy from a clean checkout. That removes them from the active site, not old Git history or existing deployment snapshots. Use the hosting/repository removal process separately if those copies need to be removed.
