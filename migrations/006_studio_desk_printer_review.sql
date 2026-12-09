BEGIN;

-- Existing private intake tables are created by migration 002. This adds a
-- separate approval queue; it does not edit intake records or publish anything.
CREATE TABLE IF NOT EXISTS print_network.studio_printer_reviews (
    request_id uuid PRIMARY KEY REFERENCES print_network.printer_applications(request_id) ON DELETE CASCADE,
    status text NOT NULL CHECK (status IN ('pending','approved','queued','rejected')),
    public_profile jsonb CHECK (public_profile IS NULL OR jsonb_typeof(public_profile) = 'object'),
    photo_permission_confirmed boolean NOT NULL DEFAULT false,
    version integer NOT NULL CHECK (version > 0),
    updated_at timestamptz NOT NULL DEFAULT now(),
    actor_id text NOT NULL CHECK (char_length(actor_id) BETWEEN 1 AND 255),
    CHECK (status NOT IN ('approved','queued') OR (public_profile IS NOT NULL AND photo_permission_confirmed))
);
CREATE UNIQUE INDEX IF NOT EXISTS studio_printer_approved_slug_idx
    ON print_network.studio_printer_reviews ((public_profile->>'slug')) WHERE status IN ('approved','queued');

CREATE TABLE IF NOT EXISTS print_network.studio_printer_review_events (
    request_id uuid NOT NULL REFERENCES print_network.printer_applications(request_id) ON DELETE CASCADE,
    version integer NOT NULL CHECK (version > 0),
    action text NOT NULL CHECK (action IN ('save','approve','reject','reopen','queue','unqueue')),
    actor_id text NOT NULL CHECK (char_length(actor_id) BETWEEN 1 AND 255),
    status_before text NOT NULL CHECK (status_before IN ('pending','approved','queued','rejected')),
    status_after text NOT NULL CHECK (status_after IN ('pending','approved','queued','rejected')),
    recorded_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (request_id,version)
);
REVOKE ALL ON TABLE print_network.studio_printer_reviews,print_network.studio_printer_review_events FROM PUBLIC;

CREATE OR REPLACE FUNCTION print_network.studio_list_printer_reviews(
    p_status text,p_limit integer,p_offset integer,p_allow_private boolean
) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $function$
    WITH scoped AS (
        SELECT a.request_id AS id, coalesce(r.status,'pending') AS status,coalesce(r.version,0) AS version,
            CASE WHEN p_allow_private IS TRUE THEN a.business_name ELSE r.public_profile->>'name' END AS "businessName",
            CASE WHEN p_allow_private IS TRUE THEN a.town ELSE r.public_profile->>'town' END AS town,
            a.received_at AS "receivedAt",r.updated_at AS "updatedAt"
        FROM print_network.printer_applications a
        LEFT JOIN print_network.studio_printer_reviews r USING(request_id)
        WHERE (p_allow_private IS TRUE OR r.status IN ('approved','queued'))
          AND (p_status = 'all' OR p_status = coalesce(r.status,'pending'))
        ORDER BY a.received_at DESC,a.request_id
        LIMIT least(greatest(coalesce(p_limit,1),1),51)
        OFFSET least(greatest(coalesce(p_offset,0),0),5000)
    )
    SELECT coalesce(jsonb_agg(to_jsonb(scoped) ORDER BY "receivedAt" DESC,id),'[]'::jsonb) FROM scoped;
$function$;

CREATE OR REPLACE FUNCTION print_network.studio_get_printer_review(
    p_request uuid,p_allow_private boolean
) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $function$
    SELECT jsonb_build_object(
        'id',a.request_id,'status',coalesce(r.status,'pending'),'version',coalesce(r.version,0),
        'businessName',CASE WHEN p_allow_private IS TRUE THEN a.business_name ELSE r.public_profile->>'name' END,
        'town',CASE WHEN p_allow_private IS TRUE THEN a.town ELSE r.public_profile->>'town' END,
        'receivedAt',a.received_at,'updatedAt',r.updated_at,'publicProfile',r.public_profile,
        'photoPermissionConfirmed',coalesce(r.photo_permission_confirmed,false)
    ) || CASE WHEN p_allow_private IS TRUE THEN jsonb_build_object(
        'contactName',a.contact_name,'contactEmail',a.contact_email,'phone',a.phone,'whatsapp',a.whatsapp,
        'website',a.website,'services',a.services,'publishWhatsapp',a.publish_whatsapp,
        'photoPositions',coalesce((SELECT jsonb_agg(p.position ORDER BY p.position)
            FROM print_network.printer_application_photos p WHERE p.request_id = a.request_id),'[]'::jsonb)
    ) ELSE '{}'::jsonb END
    FROM print_network.printer_applications a
    LEFT JOIN print_network.studio_printer_reviews r USING(request_id)
    WHERE a.request_id = p_request AND (p_allow_private IS TRUE OR r.status IN ('approved','queued'));
$function$;

CREATE OR REPLACE FUNCTION print_network.studio_get_printer_review_photo(p_request uuid,p_position smallint)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $function$
    SELECT replace(encode(p.jpeg,'base64'),chr(10),'')
    FROM print_network.printer_application_photos p
    WHERE p.request_id = p_request AND p.position = p_position;
$function$;

CREATE OR REPLACE FUNCTION print_network.studio_update_printer_review(
    p_request uuid,p_action text,p_version integer,p_actor text,p_profile jsonb,p_photo_permission boolean
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $function$
DECLARE
    v_app print_network.printer_applications%ROWTYPE;
    v_review print_network.studio_printer_reviews%ROWTYPE;
    v_before text;
    v_after text;
    v_profile jsonb;
    v_photo_permission boolean;
    v_selected integer;
    v_available integer;
BEGIN
    IF p_request IS NULL OR p_action IS NULL OR p_version IS NULL OR p_version < 0 OR p_version >= 2147483647
        OR p_actor IS NULL OR char_length(btrim(p_actor)) NOT BETWEEN 1 AND 255 OR p_actor ~ '[[:cntrl:]]' THEN
        RETURN jsonb_build_object('outcome','invalid');
    END IF;
    -- One version per accepted mutation, even across multiple function instances.
    PERFORM pg_advisory_xact_lock(hashtextextended(p_request::text,270029));
    SELECT * INTO v_app FROM print_network.printer_applications a WHERE a.request_id = p_request;
    IF NOT FOUND THEN RETURN jsonb_build_object('outcome','missing'); END IF;
    SELECT * INTO v_review FROM print_network.studio_printer_reviews r WHERE r.request_id = p_request;
    v_before := coalesce(v_review.status,'pending');
    IF p_version <> coalesce(v_review.version,0) THEN RETURN jsonb_build_object('outcome','conflict'); END IF;
    v_after := CASE
        WHEN p_action = 'save' AND v_before = 'pending' THEN 'pending'
        WHEN p_action = 'approve' AND v_before = 'pending' THEN 'approved'
        WHEN p_action = 'reject' AND v_before = 'pending' THEN 'rejected'
        WHEN p_action = 'reopen' AND v_before IN ('approved','rejected') THEN 'pending'
        WHEN p_action = 'queue' AND v_before = 'approved' THEN 'queued'
        WHEN p_action = 'unqueue' AND v_before = 'queued' THEN 'approved'
        ELSE NULL END;
    IF v_after IS NULL THEN RETURN jsonb_build_object('outcome','conflict'); END IF;
    IF (p_action = 'approve') <> (p_photo_permission IS TRUE) THEN RETURN jsonb_build_object('outcome','invalid'); END IF;
    IF p_action IN ('save','approve') THEN
        IF p_profile IS NULL OR jsonb_typeof(p_profile) <> 'object' THEN RETURN jsonb_build_object('outcome','invalid'); END IF;
        IF EXISTS (SELECT 1 FROM jsonb_object_keys(p_profile) AS field(key)
                   WHERE field.key NOT IN ('slug','name','town','region','summary','services','website','publicWhatsapp','photos'))
            OR (p_profile ? 'publicWhatsapp' AND (
                v_app.publish_whatsapp IS NOT TRUE OR p_profile->>'publicWhatsapp' IS DISTINCT FROM v_app.whatsapp
            )) THEN
            RETURN jsonb_build_object('outcome','invalid');
        END IF;
        IF p_action = 'approve' THEN
            IF NOT (p_profile ?& ARRAY['slug','name','town','region','summary','services','photos'])
                OR jsonb_typeof(p_profile->'photos') <> 'array' OR jsonb_typeof(p_profile->'services') <> 'array'
                OR p_profile->>'slug' !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
                OR nullif(p_profile->>'slug','') IS NULL THEN
                RETURN jsonb_build_object('outcome','invalid');
            END IF;
            IF jsonb_array_length(p_profile->'photos') NOT BETWEEN 6 AND 10
                OR jsonb_array_length(p_profile->'services') NOT BETWEEN 1 AND 12 THEN
                RETURN jsonb_build_object('outcome','invalid');
            END IF;
            IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_profile->'photos') photo
                       WHERE jsonb_typeof(photo) IS DISTINCT FROM 'object'
                          OR coalesce(photo->>'ordinal','') !~ '^([1-9]|10)$'
                          OR nullif(btrim(photo->>'alt'),'') IS NULL) THEN
                RETURN jsonb_build_object('outcome','invalid');
            END IF;
            SELECT count(DISTINCT photo->>'ordinal') INTO v_selected FROM jsonb_array_elements(p_profile->'photos') photo;
            SELECT count(*) INTO v_available FROM print_network.printer_application_photos p
                WHERE p.request_id = p_request
                  AND p.position::text IN (SELECT photo->>'ordinal' FROM jsonb_array_elements(p_profile->'photos') photo);
            IF v_selected <> jsonb_array_length(p_profile->'photos') OR v_selected <> v_available THEN
                RETURN jsonb_build_object('outcome','invalid');
            END IF;
        END IF;
        v_profile := p_profile;
    ELSIF p_profile IS NOT NULL THEN
        RETURN jsonb_build_object('outcome','invalid');
    ELSE
        v_profile := v_review.public_profile;
    END IF;

    v_photo_permission := CASE WHEN p_action = 'approve' THEN true
                               WHEN v_after IN ('pending','rejected') THEN false
                               ELSE coalesce(v_review.photo_permission_confirmed,false) END;
    IF v_after IN ('approved','queued') AND NOT v_photo_permission THEN
        RETURN jsonb_build_object('outcome','invalid');
    END IF;

    INSERT INTO print_network.studio_printer_reviews(request_id,status,public_profile,photo_permission_confirmed,version,actor_id)
    VALUES (p_request,v_after,v_profile,v_photo_permission,p_version+1,p_actor)
    ON CONFLICT(request_id) DO UPDATE SET status=excluded.status,public_profile=excluded.public_profile,
        photo_permission_confirmed=excluded.photo_permission_confirmed,version=excluded.version,
        updated_at=now(),actor_id=excluded.actor_id;
    INSERT INTO print_network.studio_printer_review_events(request_id,version,action,actor_id,status_before,status_after)
    VALUES (p_request,p_version+1,p_action,p_actor,v_before,v_after);
    RETURN jsonb_build_object('outcome','saved','status',v_after,'version',p_version+1);
EXCEPTION WHEN unique_violation THEN
    RETURN jsonb_build_object('outcome','slug_conflict');
END;
$function$;

REVOKE ALL ON FUNCTION print_network.studio_list_printer_reviews(text,integer,integer,boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION print_network.studio_get_printer_review(uuid,boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION print_network.studio_get_printer_review_photo(uuid,smallint) FROM PUBLIC;
REVOKE ALL ON FUNCTION print_network.studio_update_printer_review(uuid,text,integer,text,jsonb,boolean) FROM PUBLIC;

-- Provision the runtime role separately and grant EXECUTE as described in
-- docs/studio-printer-review.md. Never deploy owner credentials or give the
-- runtime direct privileges on applications, photos, reviews or audit tables.
COMMIT;
