BEGIN;

DO $seed$
DECLARE
    demo_match_id BIGINT;
    demo_match_count INTEGER;
    ticket_class_count INTEGER;
    seat_count INTEGER;
BEGIN
    IF (SELECT count(*) FROM stadiums WHERE stadium_id = 1) <> 1 THEN
        RAISE EXCEPTION 'Expected the canonical stadium row at stadium_id 1';
    END IF;

    SELECT count(*), min(match_id)
    INTO demo_match_count, demo_match_id
    FROM matches
    WHERE match_description = 'Synthetic demonstration fixture from database/seed.sql; no real event.';

    IF demo_match_count > 1 THEN
        RAISE EXCEPTION 'More than one synthetic demonstration fixture exists';
    END IF;

    IF demo_match_count = 0 THEN
        INSERT INTO matches (
            stadium_id,
            match_title,
            match_description,
            kickoff_at,
            sales_open_at,
            sales_close_at,
            match_status,
            publication_status
        )
        VALUES (
            1,
            'Demo Fixture: Example Athletic vs Sample United',
            'Synthetic demonstration fixture from database/seed.sql; no real event.',
            CURRENT_TIMESTAMP + INTERVAL '30 days',
            CURRENT_TIMESTAMP - INTERVAL '1 hour',
            CURRENT_TIMESTAMP + INTERVAL '30 days' - INTERVAL '1 hour',
            'SCHEDULED',
            'PUBLISHED'
        )
        RETURNING match_id INTO demo_match_id;
    END IF;

    SELECT count(*)
    INTO ticket_class_count
    FROM ticket_classes
    WHERE class_name IN ('VVIP', 'VIP', 'Premium', 'Regular');

    IF ticket_class_count <> 4 THEN
        RAISE EXCEPTION 'Expected the four canonical ticket classes';
    END IF;

    INSERT INTO match_ticket_prices (match_id, ticket_class_id, price, currency, active)
    SELECT demo_match_id, ticket_class.ticket_class_id, demo.price, 'KES', TRUE
    FROM (VALUES
        ('VVIP', 12000.00::NUMERIC),
        ('VIP', 8000.00::NUMERIC),
        ('Premium', 3500.00::NUMERIC),
        ('Regular', 1500.00::NUMERIC)
    ) AS demo(class_name, price)
    JOIN ticket_classes ticket_class ON ticket_class.class_name = demo.class_name
    ON CONFLICT (match_id, ticket_class_id) DO NOTHING;

    INSERT INTO match_seat_inventory (match_id, seat_id, inventory_status)
    SELECT demo_match_id, seats.seat_id, 'AVAILABLE'
    FROM seats
    ON CONFLICT (match_id, seat_id) DO NOTHING;

    SELECT count(*)
    INTO seat_count
    FROM match_seat_inventory
    WHERE match_id = demo_match_id;

    IF seat_count <> 10000 THEN
        RAISE EXCEPTION 'Expected 10000 inventory rows for the demo fixture, found %', seat_count;
    END IF;
END
$seed$;

COMMIT;
