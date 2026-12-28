-- Persistent, source-attributed OpenStreetMap discovery index.
-- External places are deliberately separate from seven.businesses, venues and offerings.
CREATE TABLE seven.osm_import_batches (
  import_batch_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_name text NOT NULL DEFAULT 'OPENSTREETMAP',
  source_scope text NOT NULL DEFAULT 'NG',
  source_file_name text NOT NULL,
  source_file_sha256 text NOT NULL CHECK (length(source_file_sha256) = 64 AND source_file_sha256 !~ '[^0-9a-f]'),
  status text NOT NULL DEFAULT 'RUNNING'
    CHECK (status IN ('RUNNING','COMPLETED','FAILED')),
  records_seen bigint NOT NULL DEFAULT 0 CHECK (records_seen >= 0),
  records_staged bigint NOT NULL DEFAULT 0 CHECK (records_staged >= 0),
  records_skipped bigint NOT NULL DEFAULT 0 CHECK (records_skipped >= 0),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  error_message text,
  CONSTRAINT osm_import_batches_completion_check CHECK (
    (status = 'RUNNING' AND completed_at IS NULL) OR
    (status IN ('COMPLETED','FAILED') AND completed_at IS NOT NULL)
  )
);

CREATE TABLE seven.external_places (
  external_place_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL,
  source_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('STAY','DINING','EXPERIENCE')),
  category text NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  name_normalized text GENERATED ALWAYS AS (lower(btrim(name))) STORED,
  address_text text,
  city text,
  state_name text,
  postcode text,
  country_code text NOT NULL DEFAULT 'ng',
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  source_tags jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_url text NOT NULL,
  import_batch_id uuid REFERENCES seven.osm_import_batches(import_batch_id),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT external_places_source_identity_unique UNIQUE (source, source_id)
);

CREATE TABLE seven.osm_place_staging (
  import_batch_id uuid NOT NULL REFERENCES seven.osm_import_batches(import_batch_id) ON DELETE CASCADE,
  source text NOT NULL DEFAULT 'OPENSTREETMAP',
  source_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('STAY','DINING','EXPERIENCE')),
  category text NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  address_text text,
  city text,
  state_name text,
  postcode text,
  country_code text NOT NULL DEFAULT 'ng',
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  source_tags jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_url text NOT NULL,
  staged_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (import_batch_id, source, source_id)
);

CREATE INDEX external_places_active_name_prefix_idx
  ON seven.external_places (name_normalized text_pattern_ops)
  WHERE is_active = true;
CREATE INDEX external_places_active_category_state_city_idx
  ON seven.external_places (kind, state_name, city)
  WHERE is_active = true;
CREATE INDEX external_places_active_location_idx
  ON seven.external_places (country_code, latitude, longitude)
  WHERE is_active = true;
CREATE INDEX osm_place_staging_batch_idx
  ON seven.osm_place_staging (import_batch_id);

COMMENT ON TABLE seven.external_places IS
  'Externally discovered places. OpenStreetMap records are community-mapped and are not 7EVEN businesses, verified partners, offerings or bookable inventory.';
COMMENT ON COLUMN seven.external_places.source_tags IS
  'Original source tags retained for provenance and ODbL attribution/compliance.';
COMMENT ON TABLE seven.osm_import_batches IS
  'Audit log for complete Nigeria-wide OpenStreetMap PBF imports. Only completed batches are published.';
COMMENT ON TABLE seven.osm_place_staging IS
  'Batch-isolated staging rows. Search must read seven.external_places, never this table.';

ALTER TABLE seven.osm_import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE seven.external_places ENABLE ROW LEVEL SECURITY;
ALTER TABLE seven.osm_place_staging ENABLE ROW LEVEL SECURITY;

DO $policies$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='seven_app') THEN
    CREATE POLICY seven_app_server_access ON seven.osm_import_batches
      FOR ALL TO seven_app USING (true) WITH CHECK (true);
    CREATE POLICY seven_app_server_access ON seven.external_places
      FOR ALL TO seven_app USING (true) WITH CHECK (true);
    CREATE POLICY seven_app_server_access ON seven.osm_place_staging
      FOR ALL TO seven_app USING (true) WITH CHECK (true);
    GRANT SELECT, INSERT, UPDATE, DELETE ON seven.osm_import_batches,
      seven.external_places, seven.osm_place_staging TO seven_app;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='seven_readonly') THEN
    CREATE POLICY seven_readonly_select_access ON seven.osm_import_batches
      FOR SELECT TO seven_readonly USING (false);
    CREATE POLICY seven_readonly_select_access ON seven.external_places
      FOR SELECT TO seven_readonly USING (true);
    CREATE POLICY seven_readonly_select_access ON seven.osm_place_staging
      FOR SELECT TO seven_readonly USING (false);
    GRANT SELECT ON seven.external_places TO seven_readonly;
  END IF;
END
$policies$;
),
  status text NOT NULL DEFAULT 'RUNNING'
    CHECK (status IN ('RUNNING','COMPLETED','FAILED')),
  records_seen bigint NOT NULL DEFAULT 0 CHECK (records_seen >= 0),
  records_staged bigint NOT NULL DEFAULT 0 CHECK (records_staged >= 0),
  records_skipped bigint NOT NULL DEFAULT 0 CHECK (records_skipped >= 0),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  error_message text,
  CONSTRAINT osm_import_batches_completion_check CHECK (
    (status = 'RUNNING' AND completed_at IS NULL) OR
    (status IN ('COMPLETED','FAILED') AND completed_at IS NOT NULL)
  )
);

CREATE TABLE seven.external_places (
  external_place_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL,
  source_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('STAY','DINING','EXPERIENCE')),
  category text NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  name_normalized text GENERATED ALWAYS AS (lower(btrim(name))) STORED,
  address_text text,
  city text,
  state_name text,
  postcode text,
  country_code text NOT NULL DEFAULT 'ng',
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  source_tags jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_url text NOT NULL,
  import_batch_id uuid REFERENCES seven.osm_import_batches(import_batch_id),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT external_places_source_identity_unique UNIQUE (source, source_id)
);

CREATE TABLE seven.osm_place_staging (
  import_batch_id uuid NOT NULL REFERENCES seven.osm_import_batches(import_batch_id) ON DELETE CASCADE,
  source text NOT NULL DEFAULT 'OPENSTREETMAP',
  source_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('STAY','DINING','EXPERIENCE')),
  category text NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  address_text text,
  city text,
  state_name text,
  postcode text,
  country_code text NOT NULL DEFAULT 'ng',
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  source_tags jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_url text NOT NULL,
  staged_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (import_batch_id, source, source_id)
);

CREATE INDEX external_places_active_name_prefix_idx
  ON seven.external_places (name_normalized text_pattern_ops)
  WHERE is_active = true;
CREATE INDEX external_places_active_category_state_city_idx
  ON seven.external_places (kind, state_name, city)
  WHERE is_active = true;
CREATE INDEX external_places_active_location_idx
  ON seven.external_places (country_code, latitude, longitude)
  WHERE is_active = true;
CREATE INDEX osm_place_staging_batch_idx
  ON seven.osm_place_staging (import_batch_id);

COMMENT ON TABLE seven.external_places IS
  'Externally discovered places. OpenStreetMap records are community-mapped and are not 7EVEN businesses, verified partners, offerings or bookable inventory.';
COMMENT ON COLUMN seven.external_places.source_tags IS
  'Original source tags retained for provenance and ODbL attribution/compliance.';
COMMENT ON TABLE seven.osm_import_batches IS
  'Audit log for complete Nigeria-wide OpenStreetMap PBF imports. Only completed batches are published.';
COMMENT ON TABLE seven.osm_place_staging IS
  'Batch-isolated staging rows. Search must read seven.external_places, never this table.';

ALTER TABLE seven.osm_import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE seven.external_places ENABLE ROW LEVEL SECURITY;
ALTER TABLE seven.osm_place_staging ENABLE ROW LEVEL SECURITY;

DO $policies$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='seven_app') THEN
    CREATE POLICY seven_app_server_access ON seven.osm_import_batches
      FOR ALL TO seven_app USING (true) WITH CHECK (true);
    CREATE POLICY seven_app_server_access ON seven.external_places
      FOR ALL TO seven_app USING (true) WITH CHECK (true);
    CREATE POLICY seven_app_server_access ON seven.osm_place_staging
      FOR ALL TO seven_app USING (true) WITH CHECK (true);
    GRANT SELECT, INSERT, UPDATE, DELETE ON seven.osm_import_batches,
      seven.external_places, seven.osm_place_staging TO seven_app;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='seven_readonly') THEN
    CREATE POLICY seven_readonly_select_access ON seven.osm_import_batches
      FOR SELECT TO seven_readonly USING (false);
    CREATE POLICY seven_readonly_select_access ON seven.external_places
      FOR SELECT TO seven_readonly USING (true);
    CREATE POLICY seven_readonly_select_access ON seven.osm_place_staging
      FOR SELECT TO seven_readonly USING (false);
    GRANT SELECT ON seven.external_places TO seven_readonly;
  END IF;
END
$policies$;
),
  status text NOT NULL DEFAULT 'RUNNING'
    CHECK (status IN ('RUNNING','COMPLETED','FAILED')),
  records_seen bigint NOT NULL DEFAULT 0 CHECK (records_seen >= 0),
  records_staged bigint NOT NULL DEFAULT 0 CHECK (records_staged >= 0),
  records_skipped bigint NOT NULL DEFAULT 0 CHECK (records_skipped >= 0),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  error_message text,
  CONSTRAINT osm_import_batches_completion_check CHECK (
    (status = 'RUNNING' AND completed_at IS NULL) OR
    (status IN ('COMPLETED','FAILED') AND completed_at IS NOT NULL)
  )
);

CREATE TABLE seven.external_places (
  external_place_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL,
  source_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('STAY','DINING','EXPERIENCE')),
  category text NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  name_normalized text GENERATED ALWAYS AS (lower(btrim(name))) STORED,
  address_text text,
  city text,
  state_name text,
  postcode text,
  country_code text NOT NULL DEFAULT 'ng',
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  source_tags jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_url text NOT NULL,
  import_batch_id uuid REFERENCES seven.osm_import_batches(import_batch_id),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT external_places_source_identity_unique UNIQUE (source, source_id)
);

CREATE TABLE seven.osm_place_staging (
  import_batch_id uuid NOT NULL REFERENCES seven.osm_import_batches(import_batch_id) ON DELETE CASCADE,
  source text NOT NULL DEFAULT 'OPENSTREETMAP',
  source_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('STAY','DINING','EXPERIENCE')),
  category text NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  address_text text,
  city text,
  state_name text,
  postcode text,
  country_code text NOT NULL DEFAULT 'ng',
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  source_tags jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_url text NOT NULL,
  staged_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (import_batch_id, source, source_id)
);

CREATE INDEX external_places_active_name_prefix_idx
  ON seven.external_places (name_normalized text_pattern_ops)
  WHERE is_active = true;
CREATE INDEX external_places_active_category_state_city_idx
  ON seven.external_places (kind, state_name, city)
  WHERE is_active = true;
CREATE INDEX external_places_active_location_idx
  ON seven.external_places (country_code, latitude, longitude)
  WHERE is_active = true;
CREATE INDEX osm_place_staging_batch_idx
  ON seven.osm_place_staging (import_batch_id);

COMMENT ON TABLE seven.external_places IS
  'Externally discovered places. OpenStreetMap records are community-mapped and are not 7EVEN businesses, verified partners, offerings or bookable inventory.';
COMMENT ON COLUMN seven.external_places.source_tags IS
  'Original source tags retained for provenance and ODbL attribution/compliance.';
COMMENT ON TABLE seven.osm_import_batches IS
  'Audit log for complete Nigeria-wide OpenStreetMap PBF imports. Only completed batches are published.';
COMMENT ON TABLE seven.osm_place_staging IS
  'Batch-isolated staging rows. Search must read seven.external_places, never this table.';

ALTER TABLE seven.osm_import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE seven.external_places ENABLE ROW LEVEL SECURITY;
ALTER TABLE seven.osm_place_staging ENABLE ROW LEVEL SECURITY;

DO $policies$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='seven_app') THEN
    CREATE POLICY seven_app_server_access ON seven.osm_import_batches
      FOR ALL TO seven_app USING (true) WITH CHECK (true);
    CREATE POLICY seven_app_server_access ON seven.external_places
      FOR ALL TO seven_app USING (true) WITH CHECK (true);
    CREATE POLICY seven_app_server_access ON seven.osm_place_staging
      FOR ALL TO seven_app USING (true) WITH CHECK (true);
    GRANT SELECT, INSERT, UPDATE, DELETE ON seven.osm_import_batches,
      seven.external_places, seven.osm_place_staging TO seven_app;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='seven_readonly') THEN
    CREATE POLICY seven_readonly_select_access ON seven.osm_import_batches
      FOR SELECT TO seven_readonly USING (false);
    CREATE POLICY seven_readonly_select_access ON seven.external_places
      FOR SELECT TO seven_readonly USING (true);
    CREATE POLICY seven_readonly_select_access ON seven.osm_place_staging
      FOR SELECT TO seven_readonly USING (false);
    GRANT SELECT ON seven.external_places TO seven_readonly;
  END IF;
END
$policies$;
),
  status text NOT NULL DEFAULT 'RUNNING'
    CHECK (status IN ('RUNNING','COMPLETED','FAILED')),
  records_seen bigint NOT NULL DEFAULT 0 CHECK (records_seen >= 0),
  records_staged bigint NOT NULL DEFAULT 0 CHECK (records_staged >= 0),
  records_skipped bigint NOT NULL DEFAULT 0 CHECK (records_skipped >= 0),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  error_message text,
  CONSTRAINT osm_import_batches_completion_check CHECK (
    (status = 'RUNNING' AND completed_at IS NULL) OR
    (status IN ('COMPLETED','FAILED') AND completed_at IS NOT NULL)
  )
);

CREATE TABLE seven.external_places (
  external_place_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL,
  source_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('STAY','DINING','EXPERIENCE')),
  category text NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  name_normalized text GENERATED ALWAYS AS (lower(btrim(name))) STORED,
  address_text text,
  city text,
  state_name text,
  postcode text,
  country_code text NOT NULL DEFAULT 'ng',
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  source_tags jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_url text NOT NULL,
  import_batch_id uuid REFERENCES seven.osm_import_batches(import_batch_id),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT external_places_source_identity_unique UNIQUE (source, source_id)
);

CREATE TABLE seven.osm_place_staging (
  import_batch_id uuid NOT NULL REFERENCES seven.osm_import_batches(import_batch_id) ON DELETE CASCADE,
  source text NOT NULL DEFAULT 'OPENSTREETMAP',
  source_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('STAY','DINING','EXPERIENCE')),
  category text NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  address_text text,
  city text,
  state_name text,
  postcode text,
  country_code text NOT NULL DEFAULT 'ng',
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  source_tags jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_url text NOT NULL,
  staged_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (import_batch_id, source, source_id)
);

CREATE INDEX external_places_active_name_prefix_idx
  ON seven.external_places (name_normalized text_pattern_ops)
  WHERE is_active = true;
CREATE INDEX external_places_active_category_state_city_idx
  ON seven.external_places (kind, state_name, city)
  WHERE is_active = true;
CREATE INDEX external_places_active_location_idx
  ON seven.external_places (country_code, latitude, longitude)
  WHERE is_active = true;
CREATE INDEX osm_place_staging_batch_idx
  ON seven.osm_place_staging (import_batch_id);

COMMENT ON TABLE seven.external_places IS
  'Externally discovered places. OpenStreetMap records are community-mapped and are not 7EVEN businesses, verified partners, offerings or bookable inventory.';
COMMENT ON COLUMN seven.external_places.source_tags IS
  'Original source tags retained for provenance and ODbL attribution/compliance.';
COMMENT ON TABLE seven.osm_import_batches IS
  'Audit log for complete Nigeria-wide OpenStreetMap PBF imports. Only completed batches are published.';
COMMENT ON TABLE seven.osm_place_staging IS
  'Batch-isolated staging rows. Search must read seven.external_places, never this table.';

ALTER TABLE seven.osm_import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE seven.external_places ENABLE ROW LEVEL SECURITY;
ALTER TABLE seven.osm_place_staging ENABLE ROW LEVEL SECURITY;

DO $policies$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='seven_app') THEN
    CREATE POLICY seven_app_server_access ON seven.osm_import_batches
      FOR ALL TO seven_app USING (true) WITH CHECK (true);
    CREATE POLICY seven_app_server_access ON seven.external_places
      FOR ALL TO seven_app USING (true) WITH CHECK (true);
    CREATE POLICY seven_app_server_access ON seven.osm_place_staging
      FOR ALL TO seven_app USING (true) WITH CHECK (true);
    GRANT SELECT, INSERT, UPDATE, DELETE ON seven.osm_import_batches,
      seven.external_places, seven.osm_place_staging TO seven_app;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='seven_readonly') THEN
    CREATE POLICY seven_readonly_select_access ON seven.osm_import_batches
      FOR SELECT TO seven_readonly USING (false);
    CREATE POLICY seven_readonly_select_access ON seven.external_places
      FOR SELECT TO seven_readonly USING (true);
    CREATE POLICY seven_readonly_select_access ON seven.osm_place_staging
      FOR SELECT TO seven_readonly USING (false);
    GRANT SELECT ON seven.external_places TO seven_readonly;
  END IF;
END
$policies$;
