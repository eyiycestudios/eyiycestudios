# Studio Desk project enquiries

The public form is at /start-a-project/. Contact still offers the legacy WhatsApp and Google Forms paths. A Studio Desk reference is issued only after the database call succeeds. The public route does not send email, start a WhatsApp conversation, look up enquiries, or expose admin data.

## Install on the test site first

1. Use the correct Neon **test** project, branch and database. Run migrations/003_studio_desk_enquiries.sql in the SQL Editor as the database owner. It uses a new schema, not the printer intake tables.
2. Create a distinct runtime role in that PostgreSQL database. Use a private, randomly generated password through a secure admin interface; never put credentials in the repository or in chat. Replace the example database name in the grant if necessary:

~~~sql
CREATE ROLE eyiyce_enquiry_writer LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE
    NOREPLICATION NOBYPASSRLS PASSWORD 'USE_A_PRIVATE_RANDOM_PASSWORD';
GRANT CONNECT ON DATABASE neondb TO eyiyce_enquiry_writer;
GRANT USAGE ON SCHEMA studio_desk TO eyiyce_enquiry_writer;
GRANT EXECUTE ON FUNCTION studio_desk.submit_project_enquiry(uuid,jsonb,text,text,text)
    TO eyiyce_enquiry_writer;
~~~

Do not grant a table permission, or give this role a Neon admin/owner role. Use a different login for an authenticated private admin inbox. Never reuse the printer intake, database owner or test password in production.

3. Set the following **secret** variables in the intended Netlify **test project** deploy context with Functions access. Leave production unchanged until separately validated and approved:
   - EYIYCE_ENQUIRY_DATABASE_URL: Neon TLS connection string for eyiyce_enquiry_writer.
   - EYIYCE_ENQUIRY_RATE_SECRET: independent, at least 32 characters, generated with a cryptographically secure password generator (for example, a 64-character random hex string, stored directly in Netlify).
4. Deploy that branch. Submit one synthetic application with an example.test address. A confirmed result must show an EY- reference. Look that exact reference up using the separate admin connection, check one matching row status is new, and verify no data is readable using the public writer role. The WhatsApp and Google Forms links should still open independently.

To check scoped permissions from an owner connection (retaining the correct test DB):

~~~sql
SELECT
    has_schema_privilege('eyiyce_enquiry_writer','studio_desk','USAGE') AS schema_usage,
    has_function_privilege('eyiyce_enquiry_writer', 'studio_desk.submit_project_enquiry(uuid,jsonb,text,text,text)', 'EXECUTE') AS can_submit,
    has_table_privilege('eyiyce_enquiry_writer','studio_desk.project_enquiries','SELECT') AS can_read_private,
    has_table_privilege('eyiyce_enquiry_writer','studio_desk.project_enquiries','INSERT') AS can_insert_directly;
~~~

The expected values are true, true, false, false. For a one-row manual admin verification, replace the example reference only and use a separate authorised private database connection:

~~~sql
SELECT reference, status, received_at
FROM studio_desk.project_enquiries
WHERE reference = 'EY-0000000000000000';
~~~

## Operational details

- POST /api/studio-desk/enquiries accepts bounded JSON, checks contact consent and a honeypot, and uses the trusted platform client IP for throttling. Only an HMAC-derived identifier (not the IP itself) is stored in separate quota buckets. Six new enquiries per source per hour and 120 total per day are allowed. Unchanged retries use the same request ID and neither create another row nor consume quota. A changed payload with a previously accepted ID cannot overwrite the first enquiry.
- Treat references as identifiers, not passwords. No anonymous lookup exists.
- If Neon is unconfigured or storage fails, the form shows no receipt, retains text in the current page for retry, and leaves both alternate contact methods available. Unfinished form data is not persisted to browser storage.
- The project form does not alter existing contact-page data collection or third-party form settings.
