# Private Events editorial desk

**Endpoint:** `/api/studio/editorial`. It never fetches an organizer or image URL, writes a public article, pushes Git, or publishes to Netlify. `queued_for_publish` is a private state, not proof of public publication. Activation belongs to the Studio operator and should begin in the separate test project.

## Configure in staging

1. In the staging database only, have the database owner apply `005_studio_desk_editorial.sql`. Select the same dedicated non-owner role already used by `EYIYCE_STUDIO_DATABASE_URL` and grant only `USAGE` and `EXECUTE` below. Do not grant access to the tables, audit or owner role. Replace `studio_runtime` with the exact reviewed runtime role.

```sql
GRANT USAGE ON SCHEMA studio_editorial TO studio_runtime;
GRANT EXECUTE ON FUNCTION studio_editorial.ingest_draft(text,text,text,jsonb) TO studio_runtime;
GRANT EXECUTE ON FUNCTION studio_editorial.list_drafts(text,integer,uuid) TO studio_runtime;
GRANT EXECUTE ON FUNCTION studio_editorial.transition_draft(uuid,integer,text,text,text) TO studio_runtime;
```

2. The Netlify Functions scope reads `EYIYCE_STUDIO_DATABASE_URL`, plus the independent research secret `EYIYCE_EDITORIAL_INGEST_SECRET` (a high-entropy 32–256 character opaque value using URL-safe letters, digits, dot, underscore, dash, or tilde). The research client and Functions runtime hold it in secret stores. It is never a Studio sign-in credential, should never appear in a prompt, repository, URL, browser bundle, or chat, and should differ between staging and production. Ingestion fails closed if this secret or the organizer allowlist is absent.
3. Set `EYIYCE_EDITORIAL_ALLOWED_HOSTS` to comma-separated exact organizer or verified organizer-authorized ticketing hostnames, such as `mboapass.com,www.biztechconf.africa` only if independently verified for the event. Add `www.` forms separately only when needed. No wildcard, redirect target, credentials, homepage-only link, or arbitrary network fetch is allowed. Use Netlify Studio sign-in configuration independently for role-protected review.

## Research and intake

`POST` with `Content-Type: application/json`, `Authorization: Bearer <research-secret>`, and `Idempotency-Key: <stable-key-for-this-exact-draft>`. JSON: `{ "action": "ingest", "draft": { ... } }`. A prepared local editorial bundle already contains the supported draft fields; start with `review.json`'s `article`, and replace `article.images` with entries mapped from `photos` as `{sourceUrl: photo.source, creator: photo.credit, license: photo.license, licenseUrl: photo.licenseUrl, alt: photo.alt, caption: photo.caption}`. Send URL metadata only, not image bytes, local paths, or personal contacts.

Draft fields are `slug`, `title`, `headline`, `summary`, `startDate`, `endDate`, `checkedDate`, `location`, `source` (`url`, `label`, `evidence`), `intro`, `sections` (2–6 entries of `heading` and `body`), and `images` (2–3 entries of the fields above). Dates use `YYYY-MM-DD` relative to Cameroon. Evidence checked more than three days ago or an expired event cannot enter, be approved, or be queued. Organizers' authenticity and photo subjects still need editorial review; only supported Commons file URLs and exact CC0, CC BY, or CC BY-SA license links enter. The server does not assert that upstream facts or rights are independently verified.

New receipt: `201 {ok:true,id,replayed:false}`. Same key and unchanged content: `200` with `replayed:true`. Changed key content, same slug, or same normalized organizer link: `409`. The bearer does not get content, reviewer activity, lists, or review status. There is a hard 48,000-byte request cap and 60 accepted research submissions per Douala day. Existing content is immutable in this release; a changed duplicate is not silently replaced. If official evidence changes, reject the obsolete draft and have the desk operator choose a controlled revision path rather than bypassing dedupe.

## Studio review

- `GET /api/studio/editorial?status=draft&limit=20` requires `editorial:read`; omit `status` for all. `before` accepts the returned `nextCursor` ID. Results have `id`, `status`, `version`, `draft`, `createdAt`, `updatedAt`, `approvedAt`, and `queuedAt`. Affiliate-only access is deliberately excluded from this event queue.
- Same-origin authenticated `POST {action:"approve",id,expectedVersion}` requires `editorial:approve` and moves a fresh `draft` to `approved`. The same capability can `reject` a `draft`, `approved`, or `queued_for_publish` item with optional private `reason`.
- Same-origin authenticated `POST {action:"queue_publish",id,expectedVersion}` requires `editorial:queue`, and only a still-fresh `approved` item becomes `queued_for_publish`. No public write is attempted. The public Events page is unchanged.
- State changes require the current `version`; refresh after `409`. The DB locks the affected draft and saves an audit entry with the stable authenticated actor ID atomically. Neither `publish` nor a `published` state exists in this API.

Before connecting a scheduled research client, validate in a separate test deploy: submit one clearly synthetic research draft, verify retry returns its original ID, verify no unauthenticated listing, have the Events Editor approve, have a Publisher queue, and verify the public Events page and sitemap did not change.

## Connecting the existing research schedule

Keep the existing 07:30 and 18:30 Africa/Douala drafting runs. After checking a new event on its official event-specific page and making a private, source-credited Wikimedia bundle through the existing [editorial CLI](event-editorial-release.md), append a **draft-only staging POST**. Keep the bearer and reviewed bundle outside the Git checkout; supply the independent staging secret through the runner's secure environment, not the task prompt or chat. Do not add another schedule, a paid API, or staff sign-in. The research task may never approve, queue, publish, commit, or push. If there is no new verified event or the runner has no bearer, stop after the private draft. Do not change the native task until a synthetic staging submission is verified.

Exact request adapter (Node.js 24; provide `EYIYCE_EDITORIAL_REVIEW_FILE` as the path to the private `review.json`). The existing Research task should use it after `prepare` and emit only status/ID:

```js
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
const secret = process.env.EYIYCE_EDITORIAL_INGEST_SECRET;
const bundlePath = process.env.EYIYCE_EDITORIAL_REVIEW_FILE;
if (!secret || !bundlePath) throw new Error('Staging research inbox is not configured');
const { article, photos } = JSON.parse(await readFile(bundlePath, 'utf8'));
const draft = { ...article, images: photos.map(photo => ({
  sourceUrl: photo.source, creator: photo.credit, license: photo.license,
  licenseUrl: photo.licenseUrl, alt: photo.alt, caption: photo.caption,
})) };
const key = 'event-' + createHash('sha256').update(JSON.stringify(draft)).digest('hex');
const result = await fetch('https://eyiycestudios27.netlify.app/api/studio/editorial', {
  method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12_000),
  headers: { 'content-type': 'application/json', authorization: 'Bearer ' + secret, 'idempotency-key': key },
  body: JSON.stringify({ action: 'ingest', draft }),
});
if (![200, 201].includes(result.status)) throw new Error('Draft inbox returned status ' + result.status);
const { id, replayed } = await result.json();
console.log(replayed ? 'Draft already received:' : 'New private draft received:', id);
```

Success means a private draft only. On `409`, leave the existing copy in place and report the conflict. The staging runner needs Internet access, access to the private review bundle, and permission to read the protected staging bearer. This example does not activate or change the existing schedule.

## Manual staging release after approval

After `005_studio_desk_editorial.sql`, apply `010_studio_desk_editorial_export.sql` in the separate staging DB and grant the same non-owner Studio runtime the additional read RPC below. No table access or public grant is needed:

```sql
GRANT EXECUTE ON FUNCTION studio_editorial.export_queued_draft(uuid,integer) TO studio_runtime;
```

1. An editor approves the draft; a Publisher separately queues that current version. Neither action publishes or changes the public Events page.
2. A Publisher or Owner can download the exact queued version via `GET /api/studio/editorial?export=<draft-id>&version=<queued-version>`. Browser session auth is required. This no-store private JSON attachment uses the existing CLI's input shape, plus `_studioApproval` with the exact draft ID, version, hash, and original photo credits. It cannot be downloaded before approval and queue, on version mismatch, after cancellation, or with stale evidence. Keep it outside the repository and never commit or publicly upload it.
3. From the isolated test checkout, run `node scripts/event-editorial.mjs prepare <downloaded-json> <new-private-review-folder> <trusted-hosts-json>`. The CLI retrieves the current Commons photo bytes. Compare the `review.json` photos to `_studioApproval.photos` (same Commons page, creator, license and caption/alt). Stop if the organizer details or image rights have changed. The export is a handoff, not a cryptographic authorization supported by the CLI. Recheck the queued version before releasing; the Desk cannot revoke an older copy already downloaded.
4. Follow the [existing staging release checks](event-editorial-release.md): explicitly approve the local review hash, then manually run `publish-test` only from the exact clean test branch with authorized write access. Otherwise run `apply-test`, review and test the diff, then use your existing safe test-branch push. Do not push `main` or change the production site.
5. Verify the exact deployed commit and article in `eyiycestudios27`. The Desk still shows **Queued for publication**; it does not claim the public website changed.
