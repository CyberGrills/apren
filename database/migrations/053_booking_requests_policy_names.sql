-- Keep booking request policies aligned with the shared seven_app / seven_readonly policy contract.
ALTER POLICY booking_requests_server_access
  ON seven.booking_requests RENAME TO seven_app_server_access;
ALTER POLICY booking_requests_readonly_deny
  ON seven.booking_requests RENAME TO seven_readonly_select_access;
