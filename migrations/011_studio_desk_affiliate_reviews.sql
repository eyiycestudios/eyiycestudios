BEGIN;

CREATE TABLE IF NOT EXISTS studio_desk.affiliate_review_decisions (
  opportunity_id text PRIMARY KEY CHECK (opportunity_id IN ('shipito','namecheap','hostinger')),
  decision text NOT NULL CHECK (decision IN ('shortlist','hold','dismiss')),
  reviewed_by text NOT NULL CHECK (reviewed_by ~ '^[A-Za-z0-9@._:-]{1,120}$'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON studio_desk.affiliate_review_decisions FROM PUBLIC;

CREATE OR REPLACE FUNCTION studio_desk.list_affiliate_reviews()
RETURNS TABLE(opportunity_id text, decision text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT r.opportunity_id,r.decision FROM studio_desk.affiliate_review_decisions r ORDER BY r.opportunity_id
$$;

CREATE OR REPLACE FUNCTION studio_desk.save_affiliate_review(text,text,text)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  INSERT INTO studio_desk.affiliate_review_decisions (opportunity_id,decision,reviewed_by)
    VALUES ($1,$2,$3)
  ON CONFLICT (opportunity_id) DO UPDATE
    SET decision=EXCLUDED.decision, reviewed_by=EXCLUDED.reviewed_by, updated_at=now()
$$;

REVOKE ALL ON FUNCTION studio_desk.list_affiliate_reviews() FROM PUBLIC;
REVOKE ALL ON FUNCTION studio_desk.save_affiliate_review(text,text,text) FROM PUBLIC;
-- Grant EXECUTE on these two functions only to the private Studio Desk runtime role.
COMMIT;
