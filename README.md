# Print Network printer submissions

The new form is available at `/print-network/join/` after deployment. Netlify Forms accepts the listing request and handles its honeypot. Netlify invokes `submission-created` after verification. That function accepts events only for `print-network-printer-submission`, validates the fields, and inserts into the private Neon table. The Netlify submission ID makes repeated event delivery safe. The thank-you page acknowledges Netlify receipt. The Neon write happens separately, and the Netlify submission remains available if the write fails.

## Stage the site

1. Use the complete Eyiyce Studios static release as the base. Merge the three files in `public/print-network/join/` into its `print-network/join/` directory. For CLI deployment, stage the complete site under `public/` next to `netlify.toml`, retaining the existing Forms HTML in the parent directory and other routes.
2. Apply `migrations/001_print_network_printer_submissions.sql` in the selected Neon branch using the Neon SQL Editor or a PostgreSQL client. For each deploy context, set the matching database connection in the Netlify site variable `PRINT_NETWORK_DATABASE_URL`. Use the Functions scope if available and mark it as a secret. Keep migrations, the runtime connection string, and function source outside the static publish directory.
3. Enable or verify Netlify form detection on the target site. Deploy the complete staged site and `netlify/functions/` together using a connected Git build, the Netlify CLI (install the dependencies locally with Node 24 first), or the [Netlify Build API source ZIP workflow](https://developers.netlify.com/guides/deploy-zip-file-to-production-website/). The Build API publishes to the target site's production URL. A static-only upload omits the event handler. Use a separate Neon branch and the corresponding Netlify environment variable for a staging deploy.
4. Submit one synthetic listing through the deployed staging form. In the Netlify Forms UI, verify it appears under `print-network-printer-submission`. Confirm Neon has exactly one row for that Netlify submission ID, the thank-you page loads, and the existing quote form still works. Check the same integration after production deployment before announcing availability. If verification fails, use the existing Netlify record and function logs to determine where processing stopped. There is no automated backfill.

Query for a known synthetic submission while verifying:

```sql
SELECT netlify_submission_id, business_name, town, received_at
FROM print_network.printer_submissions
WHERE netlify_submission_id = 'replace-with-the-test-submission-id';
```

## Local checks

Run `node --test` from this directory. The tests use a test query runner to check event filtering, input validation, parameter binding, the idempotency key, and safe failure responses. They do not require a live connection or verify deployment.

## Using this complete source package

The static site is already in `public/`. Keep this structure when adding this release to the connected Git repository. Leave existing unrelated repository configuration outside `public/`. `netlify.toml` sets Node 24, runs the form-handler tests, generates approved printer pages and sitemaps, and publishes only `public/`.

The database owner applies `migrations/001_print_network_printer_submissions.sql` in Neon. The deployed function needs a Netlify Functions secret called `PRINT_NETWORK_DATABASE_URL`. For its runtime role grant USAGE on schema `print_network` and INSERT on `print_network.printer_submissions`. Use the database owner or another authorized reviewer to inspect pending applications, separate from the site runtime role.

## Publish an approved printer

Add an entry with `slug`, `name`, `town`, `region`, `summary`, `services` (an array of strings) and optionally `website` to `content/approved-printers.json`. This file may be public. Include only details the reviewer has confirmed are appropriate for the public directory. Do not copy private application contact names, emails, or phone numbers into it. A Git-backed Netlify build will add the profile, directory entry, related links and print sitemap. An empty array leaves the existing directory unchanged.

## Event SEO

The existing Codex chat automation is scheduled at 07:30 and 18:30 (Africa/Douala) and can research and draft source-linked articles. Public publishing needs repository write access for the automation. After this source package is deployed, place articles and `events.html` under `public/`. Each `event-*.html` must have a description, its same-site canonical URL and valid Article structured data, and be linked from `public/events.html`. The build validates those items, regenerates the Events sitemap and updates robots.txt. It also maintains a focused sitemap for the principal site pages.
