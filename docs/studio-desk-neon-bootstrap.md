# Studio Desk staging: Neon and Netlify

This is for **test only**. The target is the existing [eyiyce-print-test Neon project and branch](https://console.neon.tech/app/projects/wandering-smoke-18567984/branches/br-round-firefly-bel8kkqc), database `neondb`. The branch is named “production” *inside the test Neon project*. The target website is the separate [eyiycestudios27 Netlify project](https://app.netlify.com/projects/eyiycestudios27/overview), not the production Eyiyce Studios project or `eyiycestudios.com`.

## 1. Apply the schema and grants once

From the isolated Studio Desk source checkout, run this in PowerShell:

```powershell
$file = Join-Path $env:TEMP ("eyiyce-desk-neon-" + [guid]::NewGuid().ToString("N") + ".sql")
node scripts/studio-desk-neon-bootstrap.mjs --target eyiyce-print-test --output $file
if ($LASTEXITCODE -eq 0) { Get-Content -LiteralPath $file -Raw | Set-Clipboard }
```

This makes a local, **credential-free** SQL file and copies it to the clipboard only when generation succeeds. It never contacts a database. In Neon, verify the **project and branch** match the link above, then open SQL Editor on `neondb` as the staging migration owner, paste the full SQL into a new query, and run it. Expected result: commit and “Studio Desk staging migrations and least-privilege checks passed.” Run the same SQL again safely if needed; it does not reset passwords or modify existing application data. If a guard or statement fails, stop and use its error text to diagnose. The whole operation rolls back on error. Do not remove the guard or run fragments.

The generator uses the actual nine repository migration bodies, 002 through 010, in order, with source hashes. It checks the old test `printer_submissions` table and `print_network_test_writer` role already exist and that the person running it controls that table. These are additional safeguards, not substitutes for checking the exact project/branch. Do not run this SQL on a clone, a blank branch or on production. It does not reapply migration 001 or include any affiliate payout setup. The base plan leaves affiliate review decisions disabled. To include the optional **private affiliate decisions only** migration 011, add `--with-affiliate` before `--output` in the PowerShell command and generate a new file. This adds only the two review functions to the existing restricted Studio runtime; no new credential, payout setup, enrollment, or public access. Once applied, regenerate with the same option for subsequent permission checks.

The bootstrap creates three login roles with no role memberships, administrative attributes, or ownership:
- `eyiyce_desk_test_runtime`: authenticated Desk only. It can execute explicit inbox, staff, finance-action, editorial, and printer-review functions. The finance route alone needs SELECT on the ledger view plus the narrowly listed INSERT fields and id/request number lookup on finance entries. It cannot directly read private intake or modify the finance audit. It can read only the daily Shop aggregate and execute the private editorial export route.
- `eyiyce_desk_test_enquiry`: separate public inquiry intake. It can execute only the project enquiry submission function. It cannot list enquiries or read/write the base tables and has no print/editorial access.
- `eyiyce_desk_test_shop`: optional anonymous Shop counter. It executes only the aggregate event recorder, with no row or admin reads. If not enabling collection, leave this login without a password and the matching Netlify variable unset.

The existing `print_network_test_writer` remains separate for the public printer form. Its original legacy grants remain unchanged and it gains only the new private-intake submit function; it must not be used for the Studio runtime. Never create any new app login through Neon Console’s **Add role** button, which gives wider privileges. [Neon role documentation](https://neon.com/docs/manage/roles).

## 2. Configure the private login passwords

The bootstrap intentionally provides no passwords. Use the same test project’s existing-role password reset **only if Neon offers it for the exact SQL-created role**; do not recreate the roles through the Console. If that action is unavailable, connect locally using `psql` to the verified test database as its migration owner and use these [masked psql commands](https://www.postgresql.org/docs/current/app-psql.html):

```text
\password eyiyce_desk_test_runtime
\password eyiyce_desk_test_enquiry
\password eyiyce_desk_test_shop
```

Run the last prompt only if enabling anonymous Shop counters. Choose separate, strong randomly generated secrets and save them privately. Copy/build one TLS-required Neon pooled connection URL per scoped role, on that same test branch. Use the role’s own password and URL-encode special characters if assembling by hand. Do not paste an owner URL or any password into chat, the SQL Editor, a screenshot, shell arguments, the repository, or build logs. The migration owner is for provisioning only. Re-run the credential-free bootstrap after setup if you need to recheck named roles and privileges; it will not reset passwords.

## 3. Configure test Functions

On **eyiycestudios27** in [Netlify configuration](https://app.netlify.com/projects/eyiycestudios27/configuration/env), configure Functions runtime variables in the context which actually serves the test hostname. If the site's configured branch serves its Production context, choose Production **only on this separate test project**.

| Variable | Test value |
| --- | --- |
| `EYIYCE_STUDIO_DATABASE_URL` | Scoped URL for `eyiyce_desk_test_runtime`, never the migration owner or the printer writer. |
| `EYIYCE_ENQUIRY_DATABASE_URL` | Scoped URL for `eyiyce_desk_test_enquiry`. |
| `EYIYCE_ENQUIRY_RATE_SECRET` | Independent random secret, at least 32 characters. |
| `EYIYCE_STUDIO_ORIGIN` | `https://eyiycestudios27.netlify.app` if that is the exact host used for this Desk, without trailing slash. |
| `EYIYCE_STUDIO_OWNER_EMAIL`, `EYIYCE_STUDIO_OWNER_ID` | Existing verified **Netlify Identity account on the test site**. Match the owner’s exact email and Identity UUID. Invite-only registration; do not reuse an assumed or GitHub UUID. |
| `PRINT_NETWORK_DATABASE_URL`, `PRINT_NETWORK_INTAKE_RATE_SECRET` | Keep the test printer writer URL and its own existing strong rate secret; configure separately if missing. |
| `EYIYCE_SHOP_METRICS_DATABASE_URL` | Optional scoped URL for `eyiyce_desk_test_shop`. Leave unset if not collecting anonymous Shop counts. |
| `EYIYCE_EDITORIAL_INGEST_SECRET`, `EYIYCE_EDITORIAL_ALLOWED_HOSTS` | Only if connecting the authorized draft sender. Use another independent 32+ character secret and an explicit comma-separated organizer-host list. |
| `EYIYCE_CF_ACCOUNT`, `EYIYCE_CF_WEB_SITE_TAG`, `EYIYCE_CF_READ_TOKEN`, `EYIYCE_CF_START_DATE` | Optional verified Cloudflare Web Analytics source. Leave unconfigured rather than inventing visitor numbers or reusing a broad token. |

Mark connection URLs and secrets as sensitive. See [Netlify Functions environment variables](https://docs.netlify.com/build/functions/environment-variables/). Preserve unrelated staging variables. Redeploy the exact reviewed Studio Desk commit only on the test project after configuring environment variables.

## 4. Verify before promoting anything

- Logged out, Desk printer/finance/inbox requests should deny access and send no private response. Owner sign-in must work only with the verified test Identity.
- Use a synthetic project enquiry. Confirm the public form saves it and the authenticated inbox displays it; verify signed-out visitors cannot list it.
- Verify a synthetic printer application with 6 allowed photos in staging. Check signed-out access denies; reviewer can see photos; publisher cannot see private contacts or the original photos. Approval and queue never mean the listing is already public.
- Verify a synthetic finance entry and confirm it can be viewed and updated only through the appropriate role and deliberate workflow. Do not enter real financial figures or mark an actual payment by testing.
- If Shop metric collection is enabled, verify one anonymous test cart action and checkout intent. Do not send a real order or count those clicks as revenue. An authorized Analyst may see only the aggregates.
- Confirm the original test printer writer still works after this change. Do not merge or publish to the production host from this checklist.
