BEGIN;

CREATE SCHEMA IF NOT EXISTS studio_editorial;
REVOKE ALL ON SCHEMA studio_editorial FROM PUBLIC;

CREATE TABLE IF NOT EXISTS studio_editorial.event_drafts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+){2,12}$' AND char_length(slug) <= 90),
    idempotency_key text NOT NULL UNIQUE CHECK (idempotency_key ~ '^[A-Za-z0-9._:-]{8,120}$'),
    fingerprint text NOT NULL CHECK (fingerprint ~ '^[a-f0-9]{64}$'),
    source_key text NOT NULL UNIQUE CHECK (source_key ~ '^[a-f0-9]{64}$'),
    payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object' AND octet_length(payload::text) <= 48000),
    checked_date date NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','rejected','queued_for_publish')),
    version integer NOT NULL DEFAULT 1 CHECK (version BETWEEN 1 AND 1000001),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    approved_at timestamptz,
    queued_at timestamptz,
    CHECK (end_date >= start_date AND end_date - start_date <= 31)
);
CREATE INDEX IF NOT EXISTS event_drafts_review_paging_idx
    ON studio_editorial.event_drafts (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS event_drafts_status_paging_idx
    ON studio_editorial.event_drafts (status, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS studio_editorial.event_review_audit (
    event_id uuid NOT NULL REFERENCES studio_editorial.event_drafts(id) ON DELETE CASCADE,
    version integer NOT NULL CHECK (version > 0),
    actor text NOT NULL CHECK (actor ~ '^[A-Za-z0-9@._:-]{1,120}$'),
    action text NOT NULL CHECK (action IN ('ingest','approve','reject','queue_publish')),
    status text NOT NULL CHECK (status IN ('draft','approved','rejected','queued_for_publish')),
    reason text CHECK (char_length(reason) BETWEEN 1 AND 400),
    changed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (event_id, version)
);
CREATE TABLE IF NOT EXISTS studio_editorial.event_ingest_days (
    day date PRIMARY KEY,
    n integer NOT NULL CHECK (n BETWEEN 1 AND 60)
);

REVOKE ALL ON studio_editorial.event_drafts, studio_editorial.event_review_audit, studio_editorial.event_ingest_days FROM PUBLIC;

CREATE OR REPLACE FUNCTION studio_editorial.ingest_draft(
    p_key text, p_fingerprint text, p_source_key text, p_draft jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $function$
DECLARE
    existing studio_editorial.event_drafts%ROWTYPE;
    new_id uuid;
    allowed integer;
    local_day date := (now() AT TIME ZONE 'Africa/Douala')::date;
    checked date;
    starts date;
    ends date;
BEGIN
    IF p_key IS NULL OR p_key !~ '^[A-Za-z0-9._:-]{8,120}$'
        OR p_fingerprint IS NULL OR p_fingerprint !~ '^[a-f0-9]{64}$'
        OR p_source_key IS NULL OR p_source_key !~ '^[a-f0-9]{64}$'
        OR p_draft IS NULL OR jsonb_typeof(p_draft) <> 'object'
        OR octet_length(p_draft::text) > 48000
        OR p_draft ?| ARRAY['status','version','actor','approved_at','queued_at']
        OR COALESCE(p_draft->>'slug','') !~ '^[a-z0-9]+(-[a-z0-9]+){2,12}$'
        OR COALESCE(jsonb_typeof(p_draft->'images'),'') <> 'array'
        OR COALESCE(jsonb_typeof(p_draft->'source'),'') <> 'object'
        OR COALESCE(p_draft->>'checkedDate','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        OR COALESCE(p_draft->>'startDate','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        OR COALESCE(p_draft->>'endDate','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
        RAISE EXCEPTION 'Invalid editorial draft' USING ERRCODE = '22023';
    END IF;
    IF jsonb_array_length(p_draft->'images') NOT BETWEEN 2 AND 3 THEN
        RAISE EXCEPTION 'Invalid editorial image count' USING ERRCODE = '22023';
    END IF;
    checked := (p_draft->>'checkedDate')::date;
    starts := (p_draft->>'startDate')::date;
    ends := (p_draft->>'endDate')::date;
    IF checked > local_day OR checked < local_day - 3 OR ends < local_day
        OR ends < starts OR starts > local_day + 120 OR ends - starts > 31 THEN
        RAISE EXCEPTION 'Invalid editorial dates' USING ERRCODE = '22023';
    END IF;

    PERFORM pg_advisory_xact_lock(hashtextextended(p_key, 270029));
    SELECT * INTO existing FROM studio_editorial.event_drafts WHERE idempotency_key = p_key;
    IF FOUND THEN
        IF existing.fingerprint = p_fingerprint THEN
            RETURN jsonb_build_object('outcome','same','id',existing.id);
        END IF;
        RETURN jsonb_build_object('outcome','conflict');
    END IF;

    IF EXISTS (SELECT 1 FROM studio_editorial.event_drafts WHERE source_key = p_source_key OR slug = p_draft->>'slug') THEN
        RETURN jsonb_build_object('outcome','conflict');
    END IF;
    INSERT INTO studio_editorial.event_ingest_days AS quota(day,n) VALUES (local_day,1)
        ON CONFLICT(day) DO UPDATE SET n=quota.n+1 WHERE quota.n<60 RETURNING n INTO allowed;
    IF allowed IS NULL THEN RETURN jsonb_build_object('outcome','limited'); END IF;

    INSERT INTO studio_editorial.event_drafts (slug,idempotency_key,fingerprint,source_key,payload,checked_date,start_date,end_date)
        VALUES (p_draft->>'slug',p_key,p_fingerprint,p_source_key,p_draft,checked,starts,ends)
        ON CONFLICT DO NOTHING RETURNING id INTO new_id;
    IF new_id IS NULL THEN RETURN jsonb_build_object('outcome','conflict'); END IF;
    INSERT INTO studio_editorial.event_review_audit(event_id,version,actor,action,status)
        VALUES(new_id,1,'research-service','ingest','draft');
    RETURN jsonb_build_object('outcome','saved','id',new_id);
END;
$function$;

CREATE OR REPLACE FUNCTION studio_editorial.list_drafts(p_status text, p_limit integer, p_before uuid)
    RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $function$
DECLARE
    cursor_time timestamptz;
    result jsonb;
BEGIN
    IF p_status IS NOT NULL AND p_status NOT IN ('draft','approved','rejected','queued_for_publish') OR
        p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50 THEN
        RAISE EXCEPTION 'Invalid editorial list request' USING ERRCODE = '22023';
    END IF;
    IF p_before IS NOT NULL THEN
        SELECT created_at INTO cursor_time FROM studio_editorial.event_drafts WHERE id=p_before;
        IF NOT FOUND THEN RETURN '[]'::jsonb; END IF;
    END IF;
    SELECT COALESCE(jsonb_agg(
        jsonb_build_object('id', page.id, 'status', page.status, 'version', page.version, 'draft', page.payload,
            'createdAt', page.created_at, 'updatedAt', page.updated_at, 'approvedAt', page.approved_at, 'queuedAt', page.queued_at)
        ORDER BY page.created_at DESC, page.id DESC
    ),'[]'::jsonb) INTO result
    FROM (
        SELECT id,status,version,payload,created_at,updated_at,approved_at,queued_at
          FROM studio_editorial.event_drafts
         WHERE (p_status IS NULL OR status=p_status)
           AND (p_before IS NULL OR (created_at,id)<(cursor_time,p_before))
         ORDER BY created_at DESC,id DESC LIMIT p_limit
    ) AS page;
    RETURN result;
END;
$function$;

CREATE OR REPLACE FUNCTION studio_editorial.transition_draft(
    p_id uuid, p_version integer, p_action text, p_actor text, p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $function$
DECLARE
    old studio_editorial.event_drafts%ROWTYPE;
    next_status text;
    new_version integer;
    local_day date := (now() AT TIME ZONE 'Africa/Douala')::date;
BEGIN
    IF p_id IS NULL OR p_version IS NULL OR p_version NOT BETWEEN 1 AND 1000000
        OR p_action IS NULL OR p_action NOT IN ('approve','reject','queue_publish')
        OR p_actor IS NULL OR p_actor !~ '^[A-Za-z0-9@._:-]{1,120}$'
        OR (p_reason IS NOT NULL AND (p_action <> 'reject' OR char_length(p_reason) NOT BETWEEN 1 AND 400)) THEN
        RAISE EXCEPTION 'Invalid editorial transition' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO old FROM studio_editorial.event_drafts WHERE id=p_id FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('outcome','missing'); END IF;
    IF old.version<>p_version THEN RETURN jsonb_build_object('outcome','conflict'); END IF;

    IF p_action='approve' AND old.status = 'draft' THEN
        next_status := 'approved';
    ELSIF p_action='queue_publish' AND old.status = 'approved' THEN
        next_status := 'queued_for_publish';
    ELSIF p_action='reject' AND old.status IN ('draft','approved','queued_for_publish') THEN
        next_status := 'rejected';
    ELSE
        RETURN jsonb_build_object('outcome','conflict');
    END IF;
    IF p_action IN ('approve','queue_publish')
        AND (old.checked_date<local_day - 3 OR old.checked_date>local_day OR old.end_date<local_day) THEN
        RETURN jsonb_build_object('outcome','stale');
    END IF;
    UPDATE studio_editorial.event_drafts
       SET status=next_status, version=version+1, updated_at=now(),
           approved_at=CASE WHEN p_action='approve' THEN now() ELSE approved_at END,
           queued_at=CASE WHEN p_action='queue_publish' THEN now() ELSE queued_at END
     WHERE id=p_id RETURNING version INTO new_version;
    INSERT INTO studio_editorial.event_review_audit(event_id,version,actor,action,status,reason)
         VALUES (p_id,new_version,p_actor,p_action,next_status,p_reason);
    RETURN jsonb_build_object('outcome','updated','id',p_id,'status',next_status,'version',new_version);
END;
$function$;

REVOKE ALL ON FUNCTION studio_editorial.ingest_draft(text,text,text,jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION studio_editorial.list_drafts(text,integer,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION studio_editorial.transition_draft(uuid,integer,text,text,text) FROM PUBLIC;

-- Studio operator: grant only USAGE on this schema and EXECUTE on these three functions
-- to the explicitly selected, non-owner Studio runtime database role. Do not grant table access.
COMMIT;
