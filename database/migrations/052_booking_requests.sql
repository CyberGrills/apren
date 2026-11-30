-- Persist customer booking enquiries separately from confirmed reservations and checkout.
CREATE TABLE seven.booking_requests (
  booking_request_id uuid NOT NULL,
  customer_id uuid NOT NULL REFERENCES seven.users(user_id) ON DELETE RESTRICT,
  business_id uuid NULL REFERENCES seven.businesses(business_id) ON DELETE RESTRICT,
  listing_id varchar(180) NOT NULL,
  business_name varchar(180) NOT NULL,
  category_code varchar(30) NOT NULL CHECK (category_code IN ('STAY','DINING','EXPERIENCE')),
  city varchar(120) NOT NULL DEFAULT '',
  state varchar(120) NOT NULL DEFAULT '',
  preferred_start_date date NULL,
  preferred_end_date date NULL,
  party_size integer NOT NULL DEFAULT 1 CHECK (party_size BETWEEN 1 AND 50),
  request_details varchar(2000) NOT NULL DEFAULT '',
  status_code varchar(30) NOT NULL DEFAULT 'SUBMITTED'
    CHECK (status_code IN ('SUBMITTED','UNDER_REVIEW','AWAITING_CUSTOMER','ACCEPTED','DECLINED','CANCELLED','CONVERTED')),
  business_response varchar(2000) NOT NULL DEFAULT '',
  responded_by uuid NULL REFERENCES seven.users(user_id) ON DELETE RESTRICT,
  responded_at timestamptz NULL,
  revision integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT booking_requests_pk PRIMARY KEY (booking_request_id),
  CONSTRAINT booking_requests_dates_ck CHECK (
    preferred_end_date IS NULL OR preferred_start_date IS NULL OR preferred_end_date >= preferred_start_date
  )
);
ALTER TABLE seven.booking_requests OWNER TO seven_owner;
GRANT SELECT, INSERT, UPDATE ON seven.booking_requests TO seven_app;
GRANT SELECT ON seven.booking_requests TO seven_readonly;
ALTER TABLE seven.booking_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY booking_requests_server_access
  ON seven.booking_requests FOR ALL TO seven_app
  USING (true) WITH CHECK (true);
CREATE POLICY booking_requests_readonly_deny
  ON seven.booking_requests FOR SELECT TO seven_readonly USING (false);
CREATE INDEX booking_requests_customer_recent
  ON seven.booking_requests(customer_id, created_at DESC);
CREATE INDEX booking_requests_business_recent
  ON seven.booking_requests(business_id, created_at DESC)
  WHERE business_id IS NOT NULL;
CREATE INDEX booking_requests_queue_recent
  ON seven.booking_requests(status_code, created_at DESC);
COMMENT ON TABLE seven.booking_requests IS
  'Persisted customer booking enquiries. These are not reservations, inventory holds, payment intents, or confirmed bookings.';
