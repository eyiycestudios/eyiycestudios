BEGIN;
CREATE SCHEMA IF NOT EXISTS studio_desk;
CREATE TABLE IF NOT EXISTS studio_desk.staff_members (
 identity_id uuid PRIMARY KEY, email text NOT NULL UNIQUE CHECK (length(email) BETWEEN 3 AND 254),
 role text NOT NULL CHECK (role IN ('sales-manager','project-manager','print-reviewer','events-editor','affiliate-reviewer','publisher','analyst','bookkeeper','accounts-viewer')),
 active boolean NOT NULL DEFAULT true,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS studio_desk.staff_access_changes (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_id uuid NOT NULL, subject_id uuid NOT NULL,
 old_role text, new_role text, active boolean NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON studio_desk.staff_members,studio_desk.staff_access_changes FROM PUBLIC;

CREATE OR REPLACE FUNCTION studio_desk.active_staff_role(p_id uuid,p_email text)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp
AS $$
 SELECT role FROM studio_desk.staff_members WHERE identity_id=p_id AND email=lower(p_email) AND active
$$;

CREATE OR REPLACE FUNCTION studio_desk.staff_list()
RETURNS TABLE(identity_id uuid,email text,role text,active boolean,updated_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp
AS $$ SELECT s.identity_id,s.email,s.role,s.active,s.updated_at FROM studio_desk.staff_members s ORDER BY s.updated_at DESC LIMIT 200 $$;

CREATE OR REPLACE FUNCTION studio_desk.staff_assign(p_actor uuid,p_subject uuid,p_email text,p_role text,p_active boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE previous text;
BEGIN
 IF p_actor IS NULL OR p_subject IS NULL OR p_actor=p_subject OR p_email IS NULL OR p_active IS NULL OR p_role IS NULL
 THEN RAISE EXCEPTION 'Invalid assignment'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_subject::text,78195));
 SELECT s.role INTO previous FROM studio_desk.staff_members s WHERE s.identity_id=p_subject;
 IF NOT p_active AND previous IS NULL THEN RETURN false; END IF;
 INSERT INTO studio_desk.staff_members(identity_id,email,role,active)
 VALUES(p_subject,lower(p_email),p_role,p_active)
 ON CONFLICT(identity_id) DO UPDATE SET email=excluded.email,role=excluded.role,active=excluded.active,updated_at=now();
 INSERT INTO studio_desk.staff_access_changes(actor_id,subject_id,old_role,new_role,active)
 VALUES(p_actor,p_subject,previous,p_role,p_active);
 RETURN true;
END $$;
CREATE OR REPLACE FUNCTION studio_desk.staff_activity()
RETURNS TABLE(subject_id uuid,actor_id uuid,old_role text,new_role text,active boolean,created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT a.subject_id,a.actor_id,a.old_role,a.new_role,a.active,a.created_at
 FROM studio_desk.staff_access_changes a ORDER BY a.id DESC LIMIT 150
$$;
REVOKE ALL ON FUNCTION studio_desk.active_staff_role(uuid,text),studio_desk.staff_list(),studio_desk.staff_assign(uuid,uuid,text,text,boolean),studio_desk.staff_activity() FROM PUBLIC;
-- Grant USAGE on studio_desk and EXECUTE on the four functions above
-- only to the named private Studio Desk runtime. Grant no table rights.
COMMIT;
