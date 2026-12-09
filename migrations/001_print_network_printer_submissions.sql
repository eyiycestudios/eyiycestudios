BEGIN;

CREATE SCHEMA IF NOT EXISTS print_network;

CREATE TABLE IF NOT EXISTS print_network.printer_submissions (
    netlify_submission_id text PRIMARY KEY CHECK (char_length(netlify_submission_id) BETWEEN 1 AND 128),
    business_name text NOT NULL CHECK (char_length(business_name) BETWEEN 1 AND 120),
    town text NOT NULL CHECK (char_length(town) BETWEEN 1 AND 100),
    contact_name text NOT NULL CHECK (char_length(contact_name) BETWEEN 1 AND 120),
    email text NOT NULL CHECK (char_length(email) BETWEEN 1 AND 254),
    phone text CHECK (char_length(phone) BETWEEN 1 AND 32),
    services text NOT NULL CHECK (char_length(services) BETWEEN 1 AND 1500),
    website text CHECK (char_length(website) BETWEEN 1 AND 500),
    received_at timestamptz NOT NULL DEFAULT now()
);

COMMIT;
