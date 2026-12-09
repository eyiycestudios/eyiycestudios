BEGIN;

CREATE OR REPLACE FUNCTION studio_editorial.export_queued_draft(p_id uuid, p_version integer)
    RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $function$
DECLARE
    item studio_editorial.event_drafts%ROWTYPE;
    local_day date := (now() AT TIME ZONE 'Africa/Douala')::date;
BEGIN
    IF p_id IS NULL OR p_version IS NULL OR p_version NOT BETWEEN 1 AND 1000001 THEN
        RAISE EXCEPTION 'Invalid editorial export request' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO item FROM studio_editorial.event_drafts WHERE id=p_id;
    IF NOT FOUND THEN RETURN jsonb_build_object('outcome','missing'); END IF;
    IF item.status <> 'queued_for_publish' OR item.version <> p_version
        OR item.approved_at IS NULL OR item.queued_at IS NULL THEN
        RETURN jsonb_build_object('outcome','conflict');
    END IF;
    IF item.checked_date < local_day - 3 OR item.checked_date > local_day OR item.end_date < local_day THEN
        RETURN jsonb_build_object('outcome','stale');
    END IF;
    RETURN jsonb_build_object('outcome','ready','id',item.id,'version',item.version,
        'fingerprint',item.fingerprint,'draft',item.payload);
END;
$function$;

REVOKE ALL ON FUNCTION studio_editorial.export_queued_draft(uuid,integer) FROM PUBLIC;

-- After applying migration 005, grant EXECUTE here only to the selected Studio runtime role.
-- Browser/editor/publisher role checks remain at the private Netlify endpoint.
COMMIT;
