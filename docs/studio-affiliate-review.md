# Studio Desk: affiliate reviews

This private panel records a shortlist decision, not approval to publish, contact a merchant, enroll, or use a tracked link. Evidence is dated and compiled from first-party program documentation, not a live account or earnings feed. Draft previews contain no real affiliate links and are not posted. No vendor cookies are preloaded.

- **Read:** `affiliate:read` via the existing Studio session. No source or status is returned to an unauthenticated request.
- **Write:** `affiliate:approve` via the existing Studio session and same-origin checks. The owner can mark a candidate Shortlist, Hold, or Dismiss; the latest decision is saved inside the existing private Studio database.
- **Local integration:** `renderAffiliateDesk(container)` in `public/admin/affiliate-module.js`; requests use `/api/studio/affiliate`. There is no new third-party dependency or paid service.
- **Test database setup only:** apply migration `011_studio_desk_affiliate_reviews.sql` and grant EXECUTE on `studio_desk.list_affiliate_reviews()` and `studio_desk.save_affiliate_review(text,text,text)` to the private runtime role. Do not grant public or intake accounts access. Until then the research still renders as drafts and never claims a decision is saved.
- **Shipito:** the draft contains no affiliate ID. Verify the owner’s dashboard link and current payout options before separately reviewing any external use. Use site-owned wording, no unapproved branded URL or logo, disclose the commission relationship beside any future CTA, and explain that calculator estimates omit service fees and import duties/taxes.

Focused test: `node --test test/studio-affiliate.test.mjs`. No enrollment, publication, database migration, or external configuration is performed by this change.
