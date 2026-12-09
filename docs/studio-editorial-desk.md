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
