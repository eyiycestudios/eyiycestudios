# Studio Desk: Print Network review

This is an internal review queue for the existing private, photo-enabled applications created by migration 002. It does not publish a listing, change the public form, modify intake records or contact an applicant. The legacy text-only submissions in migration 001 cannot become photo listings. Existing 65 public profiles stay in the public directory.

## Database and hosting

Use the same database as the private photo-enabled intake (verify the target before applying). Run migration `006_studio_desk_printer_review.sql` once with a trusted migration role, after migration 002. Put a scoped runtime connection in `EYIYCE_STUDIO_DATABASE_URL` as a server-only Functions secret. Never use the database owner, the public form writer, or a build-time environment variable for this connection. Your selected Studio Desk runtime role needs only the appropriate execute grants, in addition to any separate Desk auth privileges:

```sql
GRANT USAGE ON SCHEMA print_network TO studio_desk_runtime;
GRANT EXECUTE ON FUNCTION print_network.studio_list_printer_reviews(text,integer,integer,boolean),
    print_network.studio_get_printer_review(uuid,boolean),
    print_network.studio_get_printer_review_photo(uuid,smallint),
    print_network.studio_update_printer_review(uuid,text,integer,text,jsonb,boolean)
    TO studio_desk_runtime;
```

Replace `studio_desk_runtime` only with the selected restricted role. Do not give it direct rights on application, image, review, audit, or intake quota tables. The module does not log applicant details or database error payloads.

## API and permissions

All routes are same-origin under `/api/studio-desk/printers`, require an authenticated Desk capability and return no-store headers.

| Request | Behaviour |
| --- | --- |
| `GET /` | List page: `status=pending\|approved\|queued\|rejected\|all`, `limit=25` (max 50) and `offset=0`. The response gives `applications` and `nextOffset`. Role-specific defaults are pending for reviewers and approved for publishers. |
| `GET /:id` | Return the current version and approved/draft profile. Reviewers can see private source fields and photo positions; the contact details specifically require `printers:contact`. Publishers can see only approved or queued public profile fields, not private source details or the raw images. |
| `GET /:id/photos/:position` | Authenticated same-origin JPEG from the original private application, positions 1–10. Requires `printers:read`. No shareable URL, browser cache, cross-origin embedding, or raw byte access for publishers. |
| `PATCH /:id` | Same-origin JSON with `action` and current `version` (0 for a fresh application). Save or approve also carries `publicProfile`; approve additionally requires top-level `photoPermissionConfirmed:true`. A successful mutation returns `{ok,id,status,version,published:false}`. Reload on a version conflict. |

Save/approve/reject/reopen require `printers:approve`. Queue/unqueue require `printers:queue` and do not take editable public fields. The public profile permits only `slug`, `name`, `town`, `region`, `summary`, `services` (array), an optional `website` (HTTPS), optional `publicWhatsapp` (unchanged from the applicant's explicitly opted-in number), and `photos` (ordered `{ordinal,alt}` entries). Approvals need 6–10 distinct existing photos with descriptions. Free-text fields should never include private contact details.

## Operator workflow

1. Review the private submission, confirm the applicant represents the printer, and obtain permission before publishing the selected photos. The intake checkbox only permits private review and explicitly promises to ask before publishing. Record the grant privately; the approval action records who confirmed permission and when.
2. Save corrections, then approve the public profile and selected photos. Approval merely changes the internal status. A reviewer may reopen an approved or rejected submission for editing.
3. The owner or Publisher may explicitly queue an approved profile. The queue records the request and does **not** push, deploy or create any public URL. A Publisher may unqueue it without publishing. Reopening resets confirmed photo permission, so reviewers must reconfirm on reapproval.
4. A separate authorized publishing operator must verify consent and the final diff, then use the existing approved-profile publication procedure in [approved-printer-profiles.md](approved-printer-profiles.md). Mark the work publicly complete only after deployment and a verified public URL. Do not rely on the queue as a record of public release.

See [Netlify function path configuration](https://docs.netlify.com/build/functions/configuration/#multiple-paths) for the mapped routes.
