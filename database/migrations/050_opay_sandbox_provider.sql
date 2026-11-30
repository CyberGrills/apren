-- OPay cashier sandbox provider identity and execution mode.
-- This migration adds no credentials and does not enable production collection.
INSERT INTO seven.payment_providers(provider_code)
VALUES('opay')
ON CONFLICT(provider_code) DO NOTHING;

INSERT INTO seven.execution_modes(execution_mode_code)
VALUES('opay')
ON CONFLICT(execution_mode_code) DO NOTHING;
