INSERT INTO stadiums (stadium_name, alternate_name, location, country, total_capacity)
VALUES ('Raila Odinga International Stadium', 'Talanta Sports City', 'Nairobi', 'Kenya', 10000);

INSERT INTO ticket_classes (class_name, description, physical_capacity) VALUES
('VVIP', 'Very important persons', 1000),
('VIP', 'Very important persons', 1000),
('Premium', 'Premium seating', 2000),
('Regular', 'Regular seating', 6000);

INSERT INTO stands (stadium_id, stand_name, stand_code, display_order, total_capacity)
SELECT s.stadium_id, data.stand_name, data.stand_code, data.display_order, data.total_capacity
FROM stadiums s
CROSS JOIN (VALUES
    ('North Stand', 'N', 1, 2000),
    ('South Stand', 'S', 2, 2000),
    ('East Stand', 'E', 3, 1000),
    ('West Stand', 'W', 4, 1000),
    ('North-East Stand', 'NE', 5, 1000),
    ('North-West Stand', 'NW', 6, 1000),
    ('South-East Stand', 'SE', 7, 1000),
    ('South-West Stand', 'SW', 8, 1000)
) AS data(stand_name, stand_code, display_order, total_capacity)
WHERE s.stadium_name = 'Raila Odinga International Stadium';

WITH distribution(stand_code, class_name, section_count) AS (
    VALUES
        ('N', 'VVIP', 10), ('N', 'VIP', 10), ('N', 'Premium', 5), ('N', 'Regular', 15),
        ('S', 'VVIP', 10), ('S', 'VIP', 10), ('S', 'Premium', 5), ('S', 'Regular', 15),
        ('E', 'Premium', 5), ('E', 'Regular', 15),
        ('W', 'Premium', 5), ('W', 'Regular', 15),
        ('NE', 'Premium', 5), ('NE', 'Regular', 15),
        ('NW', 'Premium', 5), ('NW', 'Regular', 15),
        ('SE', 'Premium', 5), ('SE', 'Regular', 15),
        ('SW', 'Premium', 5), ('SW', 'Regular', 15)
),
numbered_sections AS (
    SELECT d.stand_code, d.class_name, n.section_number
    FROM distribution d
    CROSS JOIN LATERAL generate_series(1, d.section_count) AS n(section_number)
)
INSERT INTO sections (stand_id, ticket_class_id, section_name, section_number, zone_name, display_order, total_capacity)
SELECT st.stand_id, tc.ticket_class_id,
       st.stand_name || ' ' || tc.class_name || ' Section ' || lpad(ns.section_number::text, 2, '0'),
       ns.section_number,
       CASE WHEN tc.class_name IN ('VVIP', 'VIP') THEN 'CENTRAL' ELSE tc.class_name END,
       ns.section_number,
       50
FROM numbered_sections ns
JOIN stands st ON st.stand_code = ns.stand_code
JOIN stadiums stadium ON stadium.stadium_id = st.stadium_id
JOIN ticket_classes tc ON tc.class_name = ns.class_name
WHERE stadium.stadium_name = 'Raila Odinga International Stadium';

INSERT INTO seat_rows (section_id, row_label, display_order)
SELECT s.section_id, row_data.row_label, row_data.display_order
FROM sections s
CROSS JOIN (VALUES ('A', 1), ('B', 2), ('C', 3), ('D', 4), ('E', 5))
    AS row_data(row_label, display_order);

INSERT INTO seats (row_id, seat_number, seat_code, seat_status, display_order)
SELECT r.row_id, seat_data.seat_number,
       st.stand_code || '-' || tc.class_name || '-SEC-' ||
       lpad(s.section_number::text, 2, '0') || '-' || r.row_label || '-' ||
       lpad(seat_data.seat_number::text, 2, '0'),
       'ACTIVE',
       seat_data.seat_number
FROM seat_rows r
JOIN sections s ON s.section_id = r.section_id
JOIN stands st ON st.stand_id = s.stand_id
JOIN stadiums stadium ON stadium.stadium_id = st.stadium_id
JOIN ticket_classes tc ON tc.ticket_class_id = s.ticket_class_id
CROSS JOIN generate_series(1, 10) AS seat_data(seat_number)
WHERE stadium.stadium_name = 'Raila Odinga International Stadium';

DO $$
DECLARE
    stadium_count INTEGER;
    stand_count INTEGER;
    class_count INTEGER;
    section_count INTEGER;
    row_count INTEGER;
    seat_count INTEGER;
BEGIN
    SELECT count(*) INTO stadium_count FROM stadiums;
    SELECT count(*) INTO stand_count FROM stands;
    SELECT count(*) INTO class_count FROM ticket_classes;
    SELECT count(*) INTO section_count FROM sections;
    SELECT count(*) INTO row_count FROM seat_rows;
    SELECT count(*) INTO seat_count FROM seats;
    IF stadium_count <> 1 OR stand_count <> 8 OR class_count <> 4
       OR section_count <> 200 OR row_count <> 1000 OR seat_count <> 10000 THEN
        RAISE EXCEPTION 'Stadium inventory validation failed: stadiums %, stands %, classes %, sections %, rows %, seats %',
            stadium_count, stand_count, class_count, section_count, row_count, seat_count;
    END IF;
    IF (SELECT count(*) FROM sections WHERE ticket_class_id =
        (SELECT ticket_class_id FROM ticket_classes WHERE class_name = 'VVIP')) <> 20
       OR (SELECT count(*) FROM sections WHERE ticket_class_id =
        (SELECT ticket_class_id FROM ticket_classes WHERE class_name = 'VIP')) <> 20
       OR (SELECT count(*) FROM sections WHERE ticket_class_id =
        (SELECT ticket_class_id FROM ticket_classes WHERE class_name = 'Premium')) <> 40
       OR (SELECT count(*) FROM sections WHERE ticket_class_id =
        (SELECT ticket_class_id FROM ticket_classes WHERE class_name = 'Regular')) <> 120 THEN
        RAISE EXCEPTION 'Ticket class section distribution validation failed';
    END IF;
END $$;
