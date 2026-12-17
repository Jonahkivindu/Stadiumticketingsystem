ALTER TABLE reservations
    ADD COLUMN discount_name_snapshot VARCHAR(150),
    ADD COLUMN discount_type_snapshot VARCHAR(30),
    ADD COLUMN discount_value_snapshot NUMERIC(12,2);

ALTER TABLE tickets
    ADD COLUMN discount_name_snapshot VARCHAR(150),
    ADD COLUMN discount_type_snapshot VARCHAR(30),
    ADD COLUMN discount_value_snapshot NUMERIC(12,2);
