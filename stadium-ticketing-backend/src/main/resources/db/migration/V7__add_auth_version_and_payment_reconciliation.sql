ALTER TABLE app_users
    ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0;

ALTER TABLE payments
    ADD COLUMN last_reconciliation_attempt_at TIMESTAMPTZ;

CREATE INDEX idx_pending_payments_reconciliation
    ON payments(payment_status, created_at)
    WHERE payment_status = 'PENDING';
