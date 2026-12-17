ALTER TABLE reservations
    DROP CONSTRAINT IF EXISTS reservations_entitlement_id_key;

ALTER TABLE ticket_scans
    DROP CONSTRAINT IF EXISTS ticket_scans_scan_result_check;

ALTER TABLE ticket_scans
    ADD CONSTRAINT ticket_scans_scan_result_check CHECK (
        scan_result IN (
            'VALID', 'ALREADY_USED', 'INVALID_TICKET', 'WRONG_MATCH',
            'NOT_PAID', 'CANCELLED', 'EXPIRED', 'REDEEMED',
            'MATCH_CANCELLED', 'MATCH_POSTPONED', 'MATCH_COMPLETED', 'MATCH_NOT_ACTIVE'
        )
    );
