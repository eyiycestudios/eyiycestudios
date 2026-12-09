BEGIN;
CREATE OR REPLACE FUNCTION studio_desk.list_project_enquiries()
RETURNS TABLE(reference text,contact_name text,contact_email text,business_name text,project_type text,
  project_brief text,status text,received_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp
AS $$ SELECT e.reference,e.contact_name,e.contact_email,e.business_name,e.project_type,
 e.project_brief,e.status,e.received_at FROM studio_desk.project_enquiries e ORDER BY e.received_at DESC LIMIT 100 $$;
REVOKE ALL ON FUNCTION studio_desk.list_project_enquiries() FROM PUBLIC;
-- Only the private Studio Desk DB role should have EXECUTE on this function.
COMMIT;
