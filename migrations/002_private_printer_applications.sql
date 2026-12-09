BEGIN;

CREATE SCHEMA IF NOT EXISTS print_network;

CREATE TABLE IF NOT EXISTS print_network.printer_applications (
    request_id uuid PRIMARY KEY,
    fingerprint text NOT NULL CHECK (fingerprint ~ '^[a-f0-9]{64}$'),
    business_name text NOT NULL CHECK (char_length(business_name) BETWEEN 1 AND 120),
    town text NOT NULL CHECK (char_length(town) BETWEEN 1 AND 100),
    contact_name text NOT NULL CHECK (char_length(contact_name) BETWEEN 1 AND 120),
    contact_email text NOT NULL CHECK (char_length(contact_email) BETWEEN 3 AND 254),
    phone text CHECK (char_length(phone) BETWEEN 1 AND 32),
    whatsapp text NOT NULL CHECK (whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
    website text CHECK (char_length(website) BETWEEN 1 AND 500),
    services text NOT NULL CHECK (char_length(services) BETWEEN 1 AND 1500),
    photo_consent boolean NOT NULL CHECK (photo_consent),
    publish_whatsapp boolean NOT NULL,
    received_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS print_network.printer_application_photos (
    request_id uuid NOT NULL REFERENCES print_network.printer_applications(request_id) ON DELETE CASCADE,
    position smallint NOT NULL CHECK (position BETWEEN 1 AND 10),
    jpeg bytea NOT NULL CHECK (octet_length(jpeg) BETWEEN 32 AND 235520),
    PRIMARY KEY (request_id, position)
);

CREATE TABLE IF NOT EXISTS print_network.printer_intake_limits (
    bucket timestamptz NOT NULL,
    source text NOT NULL CHECK (source = 'daily' OR source ~ '^[a-f0-9]{64}$'),
    hits integer NOT NULL CHECK (hits > 0),
    PRIMARY KEY (source, bucket)
);

REVOKE ALL ON print_network.printer_applications, print_network.printer_application_photos,
    print_network.printer_intake_limits FROM PUBLIC;

CREATE OR REPLACE FUNCTION print_network.submit_printer_application(
    p_request uuid, p_data jsonb, p_photos jsonb, p_fingerprint text, p_source text
) RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $function$
DECLARE
    old_fingerprint text;
    hour_bucket timestamptz := date_trunc('hour', now(), 'UTC');
    day_bucket timestamptz := date_trunc('day', now(), 'UTC');
    accepted integer;
BEGIN
    IF p_request IS NULL
        OR p_fingerprint IS NULL OR p_fingerprint !~ '^[a-f0-9]{64}$'
        OR p_source IS NULL OR p_source !~ '^[a-f0-9]{64}$'
        OR p_data IS NULL OR jsonb_typeof(p_data) <> 'object'
        OR p_photos IS NULL OR jsonb_typeof(p_photos) <> 'array' THEN
        RAISE EXCEPTION 'Invalid printer application' USING ERRCODE = '22023';
    END IF;
    IF jsonb_array_length(p_photos) NOT BETWEEN 6 AND 10 THEN
        RAISE EXCEPTION 'Invalid number of printer photos' USING ERRCODE = '22023';
    END IF;

    -- Idempotency: a retry cannot duplicate records or alter an existing application.
    PERFORM pg_advisory_xact_lock(hashtextextended(p_request::text, 270027));
    SELECT fingerprint INTO old_fingerprint FROM print_network.printer_applications
      WHERE request_id = p_request;
    IF FOUND THEN
        IF old_fingerprint = p_fingerprint THEN RETURN 'same'; END IF;
        RETURN 'different';
    END IF;

    INSERT INTO print_network.printer_intake_limits AS quota(source, bucket, hits)
        VALUES (p_source, hour_bucket, 1)
        ON CONFLICT (source, bucket) DO UPDATE SET hits = quota.hits + 1 WHERE quota.hits < 8
        RETURNING hits INTO accepted;
    IF accepted IS NULL THEN RETURN 'limited'; END IF;

    INSERT INTO print_network.printer_intake_limits AS quota(source, bucket, hits)
        VALUES ('daily', day_bucket, 1)
        ON CONFLICT (source, bucket) DO UPDATE SET hits = quota.hits + 1 WHERE quota.hits < 120
        RETURNING hits INTO accepted;
    IF accepted IS NULL THEN RETURN 'limited'; END IF;

    INSERT INTO print_network.printer_applications(
        request_id, fingerprint, business_name, town, contact_name, contact_email, phone,
        whatsapp, website, services, photo_consent, publish_whatsapp
    ) VALUES (
        p_request, p_fingerprint, p_data->>'business_name', p_data->>'town',
        p_data->>'contact_name', p_data->>'contact_email', p_data->>'phone',
        p_data->>'whatsapp', p_data->>'website', p_data->>'services',
        (p_data->>'photo_consent')::boolean, (p_data->>'publish_whatsapp')::boolean
    );

    INSERT INTO print_network.printer_application_photos(request_id, position, jpeg)
        SELECT p_request, n::smallint, decode(encoded, 'base64')
        FROM jsonb_array_elements_text(p_photos) WITH ORDINALITY AS photo(encoded, n);
    RETURN 'saved';
END;
$function$;

REVOKE ALL ON FUNCTION print_network.submit_printer_application(uuid,jsonb,jsonb,text,text) FROM PUBLIC;

-- Provision the writer in Neon first; never run migrations as the Netlify role.
-- Run these grants separately for the explicitly selected runtime role:
-- GRANT USAGE ON SCHEMA print_network TO print_network_test_writer;
-- GRANT EXECUTE ON FUNCTION print_network.submit_printer_application(uuid,jsonb,jsonb,text,text)
--   TO print_network_test_writer;
-- Do not grant read/write access to the new private tables.

COMMIT;
