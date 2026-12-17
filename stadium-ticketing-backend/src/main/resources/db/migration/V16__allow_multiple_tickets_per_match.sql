-- Legacy entitlement rows remain NULL; new reservation code always sets the seat.
ALTER TABLE customer_match_entitlements
    DROP CONSTRAINT IF EXISTS customer_match_entitlements_customer_id_match_id_key,
    ADD COLUMN seat_id BIGINT REFERENCES seats(seat_id);

ALTER TABLE customer_match_entitlements
    ADD CONSTRAINT customer_match_entitlements_match_seat_fk
        FOREIGN KEY (match_id, seat_id)
        REFERENCES match_seat_inventory(match_id, seat_id),
    ADD CONSTRAINT customer_match_entitlements_customer_match_seat_key
        UNIQUE (customer_id, match_id, seat_id);

ALTER TABLE tickets
    DROP CONSTRAINT IF EXISTS tickets_customer_id_match_id_key;
