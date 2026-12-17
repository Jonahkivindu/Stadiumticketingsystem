CREATE INDEX idx_pending_payments_fair_reconciliation
    ON payments (
        (CASE WHEN last_reconciliation_attempt_at IS NULL THEN 0 ELSE 1 END),
        last_reconciliation_attempt_at,
        created_at,
        payment_id
    )
    WHERE payment_status = 'PENDING'
      AND checkout_request_id IS NOT NULL;
