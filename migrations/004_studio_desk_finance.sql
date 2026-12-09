-- Apply as migration owner; do not expose the migration-owner DSN to web clients.
BEGIN;
CREATE SCHEMA IF NOT EXISTS studio_desk;

CREATE TABLE IF NOT EXISTS studio_desk.finance_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL UNIQUE,
  kind text NOT NULL CHECK (kind IN ('sale','expense')),
  amount_fcfa integer NOT NULL CHECK (amount_fcfa > 0),
  description text NOT NULL CHECK (length(description) BETWEEN 2 AND 240),
  entry_date date NOT NULL CHECK (entry_date >= DATE '1900-01-01'),
  counterparty text CHECK (length(counterparty) <= 160),
  reference text CHECK (length(reference) <= 120),
  recorded_by text NOT NULL CHECK (length(recorded_by) BETWEEN 1 AND 200),
  recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS finance_entries_kind_timeline
  ON studio_desk.finance_entries (kind,entry_date DESC,recorded_at DESC,id DESC);

CREATE TABLE IF NOT EXISTS studio_desk.finance_actions (
  request_id uuid PRIMARY KEY,
  entry_id uuid NOT NULL REFERENCES studio_desk.finance_entries(id),
  action text NOT NULL CHECK (action IN ('confirm','void')),
  actor_id text NOT NULL CHECK (length(actor_id) BETWEEN 1 AND 200),
  action_at timestamptz NOT NULL DEFAULT now(),
  paid_on date,
  payment_reference text CHECK (length(payment_reference) <= 120),
  reason text,
  CHECK (
    (action='confirm' AND paid_on IS NOT NULL AND paid_on >= DATE '1900-01-01' AND reason IS NULL)
    OR
    (action='void' AND paid_on IS NULL AND payment_reference IS NULL AND reason IS NOT NULL AND length(reason) BETWEEN 4 AND 300)
  ),
  UNIQUE(entry_id,action)
);

CREATE OR REPLACE FUNCTION studio_desk.finance_no_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  RAISE EXCEPTION 'Finance ledger facts are append-only' USING ERRCODE='23514';
END;
$$;
DROP TRIGGER IF EXISTS finance_entries_no_mutation ON studio_desk.finance_entries;
CREATE TRIGGER finance_entries_no_mutation
BEFORE UPDATE OR DELETE OR TRUNCATE ON studio_desk.finance_entries
FOR EACH STATEMENT EXECUTE FUNCTION studio_desk.finance_no_mutation();
DROP TRIGGER IF EXISTS finance_actions_no_mutation ON studio_desk.finance_actions;
CREATE TRIGGER finance_actions_no_mutation
BEFORE UPDATE OR DELETE OR TRUNCATE ON studio_desk.finance_actions
FOR EACH STATEMENT EXECUTE FUNCTION studio_desk.finance_no_mutation();

CREATE OR REPLACE VIEW studio_desk.finance_ledger AS
SELECT e.id,e.request_id,e.kind,e.description,e.counterparty,e.reference,e.amount_fcfa,e.entry_date,e.recorded_at,e.recorded_by,
  CASE WHEN v.request_id IS NOT NULL THEN 'voided'
       WHEN c.request_id IS NOT NULL THEN 'confirmed' ELSE 'awaiting' END AS status,
  c.action_at AS confirmed_at,c.actor_id AS confirmed_by,c.paid_on,c.payment_reference,
  v.action_at AS voided_at,v.actor_id AS voided_by,v.reason AS void_reason
FROM studio_desk.finance_entries e
LEFT JOIN studio_desk.finance_actions c ON c.entry_id=e.id AND c.action='confirm'
LEFT JOIN studio_desk.finance_actions v ON v.entry_id=e.id AND v.action='void';

-- The app role does not need direct INSERT on finance_actions or UPDATE on finance_entries.
-- This entry lock serializes confirm/void races. Each subsequent statement reads the settled
-- state under PostgreSQL's normal READ COMMITTED default.
CREATE OR REPLACE FUNCTION studio_desk.finance_apply_action(
  p_entry_id uuid,p_request_id uuid,p_action text,p_actor text,p_paid_on date,p_payment_reference text,p_reason text
)
RETURNS TABLE(entry_key uuid,resulting_status text,is_retry boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  prior studio_desk.finance_actions%ROWTYPE;
  current_status text;
  new_request uuid;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('confirm','void') THEN
    RAISE EXCEPTION 'Invalid finance action' USING ERRCODE='23514';
  END IF;
  PERFORM id FROM studio_desk.finance_entries WHERE id=p_entry_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN QUERY SELECT p_entry_id,'missing'::text,false;
    RETURN;
  END IF;
  SELECT status INTO current_status FROM studio_desk.finance_ledger WHERE id=p_entry_id;
  SELECT * INTO prior FROM studio_desk.finance_actions WHERE request_id=p_request_id;
  IF FOUND THEN
    IF prior.entry_id=p_entry_id AND prior.action=p_action AND prior.actor_id=p_actor
       AND prior.paid_on IS NOT DISTINCT FROM p_paid_on
       AND prior.payment_reference IS NOT DISTINCT FROM p_payment_reference
       AND prior.reason IS NOT DISTINCT FROM p_reason THEN
      RETURN QUERY SELECT p_entry_id,current_status,true;
    ELSE
      RETURN QUERY SELECT p_entry_id,'conflict'::text,false;
    END IF;
    RETURN;
  END IF;
  IF current_status='voided' OR (p_action='confirm' AND current_status<>'awaiting') THEN
    RETURN QUERY SELECT p_entry_id,'conflict'::text,false;
    RETURN;
  END IF;
  INSERT INTO studio_desk.finance_actions(request_id,entry_id,action,actor_id,paid_on,payment_reference,reason)
    VALUES(p_request_id,p_entry_id,p_action,p_actor,p_paid_on,p_payment_reference,p_reason)
    ON CONFLICT(request_id) DO NOTHING RETURNING request_id INTO new_request;
  IF new_request IS NULL THEN
    RETURN QUERY SELECT p_entry_id,'conflict'::text,false;
    RETURN;
  END IF;
  RETURN QUERY SELECT p_entry_id,CASE WHEN p_action='confirm' THEN 'confirmed' ELSE 'voided' END,false;
END;
$$;
REVOKE ALL ON TABLE studio_desk.finance_entries,studio_desk.finance_actions,studio_desk.finance_ledger FROM PUBLIC;
REVOKE ALL ON FUNCTION studio_desk.finance_no_mutation() FROM PUBLIC;
REVOKE ALL ON FUNCTION studio_desk.finance_apply_action(uuid,uuid,text,text,date,text,text) FROM PUBLIC;
COMMIT;
