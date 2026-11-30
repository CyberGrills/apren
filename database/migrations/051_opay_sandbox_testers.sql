-- Controlled OPay sandbox access for approved investor/demo customer accounts.
-- Sandbox checkout can be exposed on the production site only behind an explicit
-- production-demo environment flag and this per-user allowlist.
CREATE TABLE seven.opay_sandbox_testers (
  tester_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES seven.users(user_id) ON DELETE RESTRICT,
  granted_by uuid NOT NULL REFERENCES seven.users(user_id) ON DELETE RESTRICT,
  reason varchar(300) NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT opay_sandbox_testers_pk PRIMARY KEY (tester_id)
);
ALTER TABLE seven.opay_sandbox_testers OWNER TO seven_owner;
GRANT SELECT, INSERT, UPDATE ON seven.opay_sandbox_testers TO seven_app;
GRANT SELECT ON seven.opay_sandbox_testers TO seven_readonly;
ALTER TABLE seven.opay_sandbox_testers ENABLE ROW LEVEL SECURITY;
CREATE POLICY seven_app_server_access
  ON seven.opay_sandbox_testers FOR ALL TO seven_app
  USING (true) WITH CHECK (true);
CREATE POLICY seven_readonly_select_access
  ON seven.opay_sandbox_testers FOR SELECT TO seven_readonly
  USING (false);
CREATE UNIQUE INDEX opay_sandbox_testers_one_active_user
  ON seven.opay_sandbox_testers(user_id)
  WHERE revoked_at IS NULL;
CREATE INDEX opay_sandbox_testers_recent
  ON seven.opay_sandbox_testers(granted_at DESC);
COMMENT ON TABLE seven.opay_sandbox_testers IS
  'Admin-managed per-customer allowlist for OPay sandbox checkout; no credentials or payment secrets are stored here.';
