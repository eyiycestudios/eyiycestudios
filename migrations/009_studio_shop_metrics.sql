-- Optional anonymous, daily Shop behavior totals; no visit-level facts.
BEGIN;
CREATE SCHEMA IF NOT EXISTS studio_desk;
CREATE TABLE IF NOT EXISTS studio_desk.shop_metric_daily (
  metric_day date NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('cart_add','checkout_intent')),
  event_count integer NOT NULL CHECK (event_count BETWEEN 1 AND 10000),
  PRIMARY KEY (metric_day,event_type)
);
CREATE OR REPLACE FUNCTION studio_desk.record_shop_metric(p_event text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  d date := (clock_timestamp() AT TIME ZONE 'Africa/Douala')::date;
  n integer;
BEGIN
  IF p_event IS NULL OR p_event NOT IN ('cart_add','checkout_intent') THEN
    RAISE EXCEPTION 'Invalid shop metric' USING ERRCODE='23514';
  END IF;
  INSERT INTO studio_desk.shop_metric_daily (metric_day,event_type,event_count)
     VALUES(d,p_event,1)
  ON CONFLICT(metric_day,event_type) DO UPDATE
     SET event_count=shop_metric_daily.event_count+1
     WHERE shop_metric_daily.event_count < 10000
     RETURNING event_count INTO n;
  IF n=1 THEN
    DELETE FROM studio_desk.shop_metric_daily WHERE metric_day < d-179;
  END IF;
END;
$$;
REVOKE ALL ON TABLE studio_desk.shop_metric_daily FROM PUBLIC;
REVOKE ALL ON FUNCTION studio_desk.record_shop_metric(text) FROM PUBLIC;
COMMIT;
