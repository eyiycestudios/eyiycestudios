BEGIN;

CREATE SCHEMA IF NOT EXISTS studio_desk;
REVOKE ALL ON SCHEMA studio_desk FROM PUBLIC;

CREATE TABLE IF NOT EXISTS studio_desk.project_enquiries (
    request_id uuid PRIMARY KEY,
    reference text UNIQUE NOT NULL CHECK (reference ~ '^EY-[A-F0-9]{16}$'),
    fingerprint text NOT NULL CHECK (fingerprint ~ '^[a-f0-9]{64}$'),
    contact_name text NOT NULL CHECK (char_length(contact_name) BETWEEN 1 AND 120),
    contact_email text NOT NULL CHECK (char_length(contact_email) BETWEEN 3 AND 254),
    contact_whatsapp text CHECK (contact_whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
    business_name text CHECK (char_length(business_name) BETWEEN 1 AND 120),
    project_type text NOT NULL CHECK (project_type IN ('website','branding','marketing','print','other')),
    budget_range text CHECK (budget_range IN ('under_100k','100k_to_300k','300k_to_1m','over_1m','not_sure')),
    timeline text CHECK (timeline IN ('within_month','one_to_three_months','three_or_more_months','not_sure')),
    project_brief text NOT NULL CHECK (char_length(project_brief) BETWEEN 15 AND 4000),
    contact_consent boolean NOT NULL CHECK (contact_consent),
    status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_review','contacted','closed')),
    received_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS project_enquiries_recent
    ON studio_desk.project_enquiries (received_at DESC);
CREATE TABLE IF NOT EXISTS studio_desk.project_enquiry_limits (
    source text NOT NULL CHECK (source = 'daily' OR source ~ '^[a-f0-9]{64}$'),
    bucket timestamptz NOT NULL,
    hits smallint NOT NULL CHECK (hits BETWEEN 1 AND 120),
    PRIMARY KEY (source, bucket)
);

REVOKE ALL ON studio_desk.project_enquiries, studio_desk.project_enquiry_limits FROM PUBLIC;

CREATE OR REPLACE FUNCTION studio_desk.submit_project_enquiry(
    p_request uuid, p_data jsonb, p_fingerprint text, p_reference text, p_source text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $function$
DECLARE
    existing_fingerprint text;
    existing_reference text;
    hour_bucket timestamptz := date_trunc('hour', now(), 'UTC');
    day_bucket timestamptz := date_trunc('day', now(), 'UTC');
    accepted integer;
BEGIN
    IF p_request IS NULL OR p_fingerprint IS NULL OR p_fingerprint !~ '^[a-f0-9]{64}$'
        OR p_reference IS NULL OR p_reference !~ '^EY-[A-F0-9]{16}$'
        OR p_source IS NULL OR p_source !~ '^[a-f0-9]{64}$'
        OR p_data IS NULL OR jsonb_typeof(p_data) <> 'object'
        OR p_data->'contact_consent' IS DISTINCT FROM 'true'::jsonb THEN
        RAISE EXCEPTION 'Invalid project enquiry' USING ERRCODE = '22023';
    END IF;

    PERFORM pg_advisory_xact_lock(hashtextextended(p_request::text, 270028));
    SELECT e.fingerprint, e.reference INTO existing_fingerprint, existing_reference
        FROM studio_desk.project_enquiries AS e WHERE e.request_id = p_request;
    IF FOUND THEN
        IF existing_fingerprint = p_fingerprint THEN
            RETURN jsonb_build_object('outcome','same','reference',existing_reference);
        END IF;
        RETURN jsonb_build_object('outcome','different');
    END IF;

    INSERT INTO studio_desk.project_enquiry_limits AS quota(source,bucket,hits)
        VALUES (p_source,hour_bucket,1)
        ON CONFLICT (source,bucket) DO UPDATE SET hits = quota.hits + 1 WHERE quota.hits < 6
        RETURNING hits INTO accepted;
    IF accepted IS NULL THEN RETURN jsonb_build_object('outcome','limited'); END IF;

    INSERT INTO studio_desk.project_enquiry_limits AS quota(source,bucket,hits)
        VALUES ('daily',day_bucket,1)
        ON CONFLICT (source,bucket) DO UPDATE SET hits = quota.hits + 1 WHERE quota.hits < 120
        RETURNING hits INTO accepted;
    IF accepted IS NULL THEN RETURN jsonb_build_object('outcome','limited'); END IF;

    INSERT INTO studio_desk.project_enquiries(
        request_id, reference, fingerprint, contact_name, contact_email, contact_whatsapp,
        business_name, project_type, budget_range, timeline, project_brief, contact_consent
    ) VALUES (
        p_request, p_reference, p_fingerprint, p_data->>'contact_name', p_data->>'contact_email',
        p_data->>'contact_whatsapp', p_data->>'business_name', p_data->>'project_type',
        p_data->>'budget_range', p_data->>'timeline', p_data->>'project_brief', true
    );
    RETURN jsonb_build_object('outcome','saved','reference',p_reference);
END;
$function$;

REVOKE ALL ON FUNCTION studio_desk.submit_project_enquiry(uuid,jsonb,text,text,text) FROM PUBLIC;

-- Run role creation and grants separately after reviewing the deployment guide.
-- The public function uses a dedicated login with only database connect,
-- studio_desk schema usage and execute on this one function. No table grants.

COMMIT;
