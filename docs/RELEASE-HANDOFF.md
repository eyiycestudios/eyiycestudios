# Eyiyce Studios release handoff

This is a **source release**, not a Netlify drag-and-drop upload. The photo form requires the Netlify Function and an isolated Neon database. Do not publish this source to the production site until the checklist below passes on the test project.

## 1. Prepare the existing test database

1. If you received the separate `Eyiyce-Test-Neon-Photo-Intake.sql` file, it combines steps 1 and 2. In Neon, open **eyiyce-print-test → production branch → neondb** as the owner. The branch named “production” is inside the test project, not the real site’s database. Run `migrations/002_private_printer_applications.sql`. It adds new private tables without changing old printer submissions.
2. Give the existing **test** writer only the new permission it needs:

```sql
GRANT USAGE ON SCHEMA print_network TO print_network_test_writer;
GRANT EXECUTE ON FUNCTION print_network.submit_printer_application(uuid,jsonb,jsonb,text,text)
  TO print_network_test_writer;
```

Do not grant the writer SELECT or other privileges on the new private tables. Its previous access to the old text-only table is separate. Do not delete the old form or old submission records during this release.

3. In Netlify, open **eyiycestudios27**, not the similarly named live project. Keep the existing `PRINT_NETWORK_DATABASE_URL` pointing to the test writer. Add `PRINT_NETWORK_INTAKE_RATE_SECRET` as a **secret** in the test project’s **Production** deploy context with **Functions** access (include other scopes only if the plan requires it). Generate a long random value, for example `$b=New-Object byte[] 32; $rng=[Security.Cryptography.RandomNumberGenerator]::Create(); try { $rng.GetBytes($b); [BitConverter]::ToString($b).Replace('-','') } finally { $rng.Dispose() }` in Windows PowerShell, then enter it directly in Netlify. Do not send credentials in chat or save them in Git. Use a separate independent secret for production later.
4. Push the release commit to `preview/printer-onboarding-event-seo`. Confirm Netlify marks that exact commit **Published**, not merely **Deploy successful**. If it only built the commit, use **Publish deploy** on **eyiycestudios27** only. If deployment fails, keep the current published deploy and read the build log rather than retrying blindly.

## 2. Test on the published test site

- Open `/print-network/join/` at phone and desktop widths. Try five and eleven photos (must not send), then fill synthetic contact details and send six photos. Repeat with ten if validating the upper boundary. Never use customer details for test applications.
- Only a saved request should navigate to **Listing request received**. Verify one private application and the exact photo count in Neon using the owner, not the Netlify writer. On transient errors, retry the same form without editing the fields; retrying should not duplicate the record. Verify that the application does not appear in the public directory.
- For a profile review, use the local review command below and build an approved sample **in a separate QA copy**, not the deployed public test listings. Check the gallery order, approved WhatsApp link, related-print-business links, and public sitemap.
- Confirm **Events** opens, the intro slider and both article links work and show image credits, and the Christmas Bonus page still shows 99,000 FCFA. Check Home, Services, Pricing, Portfolio, Business Feed and Contact on a phone as well as desktop. **No production cutover until these checks pass.**

## Printer review and publication

Use Node 24 and install dependencies with `npm install` once. In a trusted terminal set `PRINT_NETWORK_REVIEW_DATABASE_URL` for a **separate** Neon reviewer account limited to read access on the two private application tables. Keep this local; never put it in Netlify or repository files.

```text
node scripts/review-printer-application.mjs list
node scripts/review-printer-application.mjs review <application-uuid>
node scripts/review-printer-application.mjs approve <application-uuid> <reviewed-public-json>
npm test
npm run build
```

Open the private review folder locally. Ask the business to approve the public photos and exact public listing separately. Never commit the private review folder or the private contact details. The approval JSON is a deliberate public selection; see `docs/approved-printer-profiles.md`. Fields are `slug`, `name`, `town`, `region`, `summary`, `services` (array), optional `website` (HTTPS), `photoPermissionConfirmed: true`, `publishWhatsapp` (boolean), and `photos` (6–10 ordered objects of `position` and descriptive `alt` text). The script refuses to publish WhatsApp if the business did not opt in. Review the resulting diff and serve the build before approving deployment. Private originals remain in Neon; only compressed selected photos and approved public fields enter the repository.

Scheduled printer housekeeping is not enabled by this release. The owner should regularly clear expired rate counters (e.g. older than seven days) and remove obsolete private applications according to the studio’s retention policy. Deleting a private application cascades to its private photos but does not withdraw an already approved public listing. Withdraw a public listing by editing the approved manifest and redeploying; also remove the associated approved source photos from Git going forward.

## Events and production cutover

Keep article drafts outside `public/`. The Events editorial workflow downloads and credits permitted photos, builds a reviewed release and offers a test-branch publishing command. It does not activate a scheduler or grant Git credentials. See `docs/event-editorial-release.md` for the schedule prompt and review workflow. No unreviewed articles go live and no production publishing schedule is claimed active.

Before going live with this larger release, identify and back up the exact currently published Netlify deployment, reconcile its files and settings against the candidate, confirm the live database is separate from the test database, apply the migration there under an owner, and set the live writer and new rate secret directly in Netlify. Use a production deploy preview and verify intact Christmas links, print directory, lead/contact and quote forms, and Events. Never merge the test branch into an unverified live `main`. Keep the previous published deploy available for rollback.
