ALTER TABLE loyalty_settings
    ADD COLUMN eligible_purchase_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (eligible_purchase_amount >= 0),
    ADD COLUMN maximum_redemption_amount NUMERIC(12,2) CHECK (maximum_redemption_amount IS NULL OR maximum_redemption_amount >= 0);

UPDATE loyalty_settings SET redemption_enabled = FALSE;

INSERT INTO loyalty_settings
    (settings_id, points_per_kes, kes_per_point, minimum_redemption_points,
     maximum_redemption_percentage, maximum_redemption_amount,
     eligible_purchase_amount, redemption_enabled, earning_enabled)
VALUES (1, 0, 0, 0, NULL, NULL, 0, FALSE, FALSE)
ON CONFLICT (settings_id) DO NOTHING;
