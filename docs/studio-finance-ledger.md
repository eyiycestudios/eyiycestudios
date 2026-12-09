# Private Studio Desk finance ledger

The finance ledger starts empty. It does not extract amounts, dates, or revenue from the archive. Record a payment only from an actual business record, and confirm it when funds are received (sale) or paid (expense). Finance confirmations are manual attestations, not bank integrations.

## Access

| Studio Desk role | Read and record sales | Read and record expenses | Confirm payments or void entries |
| --- | --- | --- | --- |
| Owner | Yes | Yes | Yes |
| Sales manager | Yes | No | No |
| Bookkeeper | Yes | Yes | Yes |
| Accounts viewer | No | No | No |

An entry is always **awaiting** on creation. Confirmation and voiding add separate, timestamped audit rows, including the authenticated staff ID. A void removes the entry from active totals, without losing its earlier history. Void the incorrect record with a reason and create a replacement rather than silently editing amounts. The API has no update or delete operation.

## Configure a test deployment

1. Provision a private Neon database/branch for Studio Desk distinct from the public printer writer if possible. Apply Studio Desk’s identity migration and `migrations/004_studio_desk_finance.sql` as migration owner. There is no sample financial data.
2. Grant the private server runtime role only the required Studio Desk privileges. These finance-specific statements supplement the identity and other module grants. Replace the illustrative role name with the actual provisioned server runtime role:
   ~~~sql
   GRANT USAGE ON SCHEMA studio_desk TO studio_desk_runtime;
   GRANT SELECT ON studio_desk.finance_ledger TO studio_desk_runtime;
   GRANT INSERT ON studio_desk.finance_entries TO studio_desk_runtime;
   GRANT SELECT (id, request_id) ON studio_desk.finance_entries TO studio_desk_runtime;
   GRANT EXECUTE ON FUNCTION studio_desk.finance_apply_action(uuid,uuid,text,text,date,text,text) TO studio_desk_runtime;
   ~~~
3. Set the connection string as secret, Functions-scoped Netlify environment variable `EYIYCE_STUDIO_DATABASE_URL` for the test project's intended deploy context. Never copy it into public files, chat, or logs. Do not use the public printer submission role for this connection string.
4. In the private test environment, use distinct staff accounts to verify the role matrix. Create synthetic entries only, confirm one, void another and verify totals and audit fields. Verify Accounts viewer cannot fetch this API. Do not put customer information into a staging test.

## Same-origin JSON API

`GET /api/studio/finance?kind=all&limit=50&offset=0` returns the authorized list and summary. Use `kind=sale` or `kind=expense` to narrow the view. Sales-only sessions never receive expense numbers or records. Summary keys are `sales` and `expenses` when authorized; each contains `awaiting_fcfa`, `confirmed_fcfa`, and `voided_fcfa`. Totals cover all permitted entries of the requested kind, not just the current page. Entry audit metadata includes `recorded_at`, `recorded_by`, `confirmed_at`, `confirmed_by`, `paid_on`, `payment_reference`, `voided_at`, `voided_by`, and `void_reason` when present. `has_more` indicates a further page.

`POST /api/studio/finance` requires an authenticated same-origin request with `Content-Type: application/json` and one of:

- `{action:"record",kind:"sale"|"expense",request_id,amount_fcfa,description,entry_date,counterparty?,reference?}`
- `{action:"confirm",entry_id,request_id,paid_on,payment_reference?}`
- `{action:"void",entry_id,request_id,reason}`

Amounts are positive whole FCFA (maximum 2,147,483,647 per entry). Dates are ISO “YYYY-MM-DD” and cannot be in the future in Cameroon. The request ID is a random v4 UUID generated once per operation and reused on network retry. Reusing it for different data returns HTTP 409. Success returns `{ok:true,id,status,idempotent}`. Failure returns a safe message and HTTP status without revealing database details. This ledger does not attach financial receipts, handle partial payments, or access banks.
