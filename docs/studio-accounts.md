# Studio Desk Accounts archive

## Who can use it

Open **Accounts** as the owner or an Accounts Viewer. The browser module shows a read-only snapshot and does not have a create, edit, approve, or payment workflow. The Accounts Viewer cannot use the Sales & expenses ledger. Authorization is enforced by the server, not the menu.

## What is in the archive

The current release uses the sourced Eyiyce Approved Projects register, excluding free-form notes, contact data, personal details, actual payments, and unverified dates:

| Category | Records | Assigned estimate per row |
| --- | ---: | ---: |
| Print Network directory listings | 65 | 300,000 FCFA |
| Business Feed and case-study profiles | 26 | 300,000 FCFA |
| Website projects | 18 | 150,000 FCFA |

These are assigned planning estimates. A public mention or directory listing does not establish a client engagement. An estimate is not an invoice, receipt, or actual revenue. The snapshot has no verified completion dates or confirmed amounts received. Studio-owned projects are not client invoices. No archive amounts are recorded in the actual Sales & expenses ledger.

Use the category filters and search to narrow the records. **Download CSV (Excel)** exports all matching rows, including those not yet displayed. Excel and spreadsheet apps can open the UTF-8 CSV. The archive and export include category, public brand or project name, assigned estimate in FCFA, project URL, and public evidence URL.

## Integration

- GET /api/studio-desk/archive requires archive:read and supplies snapshot rows, counts and the estimate notice.
- GET /api/studio-desk/archive?format=csv requires archive:export and returns a private, non-cacheable CSV attachment.
- The optional category values are printer, business-profile, website and all. The optional q searches names case- and accent-insensitively. No write methods are supported.
- netlify/shared/studio-archive-data.mjs is bundled only with the server function; it is not under public. Update it only from the curated, sourced register, preserving the minimal field allowlist. No database changes or new credentials are needed. Never include contact fields or copy a register estimate into the financial ledger.
- Verify with npm test. No API calls to the actual ledger or third-party resources are made by this module.
