DO $$
DECLARE
    stadiums_count INTEGER;
    stadium_id_value BIGINT;
    stands_count INTEGER;
    classes_count INTEGER;
    sections_count INTEGER;
    rows_count INTEGER;
    seats_count INTEGER;
BEGIN
    SELECT count(*), min(stadium_id) INTO stadiums_count, stadium_id_value FROM stadiums;
    SELECT count(*) INTO stands_count FROM stands;
    SELECT count(*) INTO classes_count FROM ticket_classes;
    SELECT count(*) INTO sections_count FROM sections;
    SELECT count(*) INTO rows_count FROM seat_rows;
    SELECT count(*) INTO seats_count FROM seats;

    IF stadiums_count <> 1 OR stadium_id_value <> 1
       OR stands_count <> 8 OR classes_count <> 4
       OR sections_count <> 200 OR rows_count <> 1000 OR seats_count <> 10000 THEN
        RAISE EXCEPTION
            'Stadium migration precondition failed: stadiums %, stadium_id %, stands %, classes %, sections %, rows %, seats %',
            stadiums_count, stadium_id_value, stands_count, classes_count,
            sections_count, rows_count, seats_count;
    END IF;

    IF EXISTS (
        SELECT 1
        FROM (VALUES
            ('VVIP', 1000),
            ('VIP', 1000),
            ('Premium', 2000),
            ('Regular', 6000)
        ) expected(class_name, expected_seats)
        LEFT JOIN (
            SELECT tc.class_name, count(*) AS seat_count
            FROM seats seat
            JOIN seat_rows sr ON sr.row_id = seat.row_id
            JOIN sections sec ON sec.section_id = sr.section_id
            JOIN ticket_classes tc ON tc.ticket_class_id = sec.ticket_class_id
            GROUP BY tc.class_name
        ) actual ON actual.class_name = expected.class_name
        WHERE actual.seat_count IS DISTINCT FROM expected.expected_seats
    ) THEN
        RAISE EXCEPTION 'Stadium migration precondition failed: ticket-class seat totals do not match';
    END IF;
END $$;

ALTER TABLE app_users DROP CONSTRAINT IF EXISTS valid_staff_role;
ALTER TABLE app_users ADD CONSTRAINT valid_staff_role CHECK (
    (account_type = 'CUSTOMER' AND staff_role IS NULL)
    OR (account_type = 'STAFF' AND staff_role IN (
        'SUPER_ADMIN', 'STADIUM_ADMIN', 'TICKETING_MANAGER', 'FINANCE_OFFICER',
        'GATE_ATTENDANT', 'CUSTOMER_SUPPORT', 'REPORTING_OFFICER'
    ))
);

ALTER TABLE sections
    DROP CONSTRAINT IF EXISTS sections_total_capacity_check,
    DROP CONSTRAINT IF EXISTS sections_stand_id_section_name_key,
    DROP CONSTRAINT IF EXISTS sections_stand_id_ticket_class_id_section_number_key;

ALTER TABLE seat_rows
    DROP CONSTRAINT IF EXISTS seat_rows_section_id_row_label_key,
    DROP CONSTRAINT IF EXISTS seat_rows_section_id_display_order_key,
    DROP CONSTRAINT IF EXISTS seat_rows_row_label_check;

ALTER TABLE seats
    DROP CONSTRAINT IF EXISTS seats_row_id_seat_number_key,
    DROP CONSTRAINT IF EXISTS seats_seat_number_check;

CREATE TEMPORARY TABLE _ticket_class_map (
    class_name VARCHAR(30) PRIMARY KEY,
    class_order INTEGER NOT NULL,
    section_capacity INTEGER NOT NULL
) ON COMMIT DROP;

INSERT INTO _ticket_class_map (class_name, class_order, section_capacity) VALUES
    ('VVIP', 1, 125),
    ('VIP', 2, 125),
    ('Premium', 3, 250),
    ('Regular', 4, 750);

CREATE TEMPORARY TABLE _original_seat_classes ON COMMIT DROP AS
SELECT seat.seat_id, sec.ticket_class_id
FROM seats seat
JOIN seat_rows sr ON sr.row_id = seat.row_id
JOIN sections sec ON sec.section_id = sr.section_id;

CREATE TEMPORARY TABLE _layout_sections ON COMMIT DROP AS
WITH section_candidates AS (
    SELECT sec.section_id, sec.stand_id,
           row_number() OVER (PARTITION BY sec.stand_id ORDER BY sec.section_id) AS section_slot
    FROM sections sec
),
targets AS (
    SELECT st.stand_id, st.stand_code, st.stand_name, st.display_order AS stand_order,
           tc.ticket_class_id, tc.class_name, map.class_order,
           map.section_capacity, candidate.section_id
    FROM stands st
    CROSS JOIN _ticket_class_map map
    JOIN ticket_classes tc ON tc.class_name = map.class_name
    JOIN section_candidates candidate
      ON candidate.stand_id = st.stand_id AND candidate.section_slot = map.class_order
)
SELECT * FROM targets;

CREATE TEMPORARY TABLE _layout_rows ON COMMIT DROP AS
WITH candidates AS (
    SELECT sr.row_id, st.stand_id,
           row_number() OVER (PARTITION BY st.stand_id ORDER BY sr.row_id) AS row_slot
    FROM seat_rows sr
    JOIN sections sec ON sec.section_id = sr.section_id
    JOIN stands st ON st.stand_id = sec.stand_id
),
selected AS (
    SELECT row_id, stand_id,
           ((row_slot - 1) / 20) + 1 AS class_order,
           ((row_slot - 1) % 20) + 1 AS row_order
    FROM candidates
    WHERE row_slot <= 80
)
SELECT selected.row_id, target.stand_id, target.ticket_class_id, target.section_id,
       selected.row_order, chr((64 + selected.row_order)::integer) AS row_label,
       target.section_capacity,
       (target.section_capacity / 20)
            + CASE WHEN selected.row_order <= (target.section_capacity % 20) THEN 1 ELSE 0 END
            AS row_capacity
FROM selected
JOIN _layout_sections target
  ON target.stand_id = selected.stand_id AND target.class_order = selected.class_order;

CREATE TEMPORARY TABLE _layout_row_ranges ON COMMIT DROP AS
SELECT rows.*,
       sum(row_capacity) OVER (PARTITION BY section_id ORDER BY row_order)
           - row_capacity AS row_start
FROM _layout_rows rows;

CREATE TEMPORARY TABLE _seat_layout ON COMMIT DROP AS
WITH ordered_seats AS (
    SELECT original.seat_id, original.ticket_class_id,
           row_number() OVER (PARTITION BY original.ticket_class_id ORDER BY original.seat_id) AS class_seat_order
    FROM _original_seat_classes original
)
SELECT ordered.seat_id,
       row_range.row_id,
       (class_offset.seat_offset - row_range.row_start + 1)::INTEGER AS seat_number,
       target.stand_code || '-' || target.class_name || '-SEC-01-' ||
           row_range.row_label || '-' ||
           lpad((class_offset.seat_offset - row_range.row_start + 1)::TEXT, 2, '0') AS seat_code
FROM ordered_seats ordered
JOIN _layout_sections target
  ON target.ticket_class_id = ordered.ticket_class_id
 AND target.stand_order = ((ordered.class_seat_order - 1) / target.section_capacity) + 1
CROSS JOIN LATERAL (
    SELECT ((ordered.class_seat_order - 1) % target.section_capacity)::INTEGER AS seat_offset
) class_offset
JOIN _layout_row_ranges row_range
  ON row_range.section_id = target.section_id
 AND class_offset.seat_offset >= row_range.row_start
 AND class_offset.seat_offset < row_range.row_start + row_range.row_capacity;

ALTER TABLE tickets
    ADD COLUMN IF NOT EXISTS match_title_snapshot VARCHAR(200),
    ADD COLUMN IF NOT EXISTS stand_name_snapshot VARCHAR(80),
    ADD COLUMN IF NOT EXISTS section_name_snapshot VARCHAR(120),
    ADD COLUMN IF NOT EXISTS row_label_snapshot CHAR(1),
    ADD COLUMN IF NOT EXISTS seat_number_snapshot INTEGER,
    ADD COLUMN IF NOT EXISTS seat_code_snapshot VARCHAR(80);

UPDATE matches m
SET match_title = COALESCE(
        NULLIF(m.match_title, ''),
        home.team_name || ' vs ' || away.team_name,
        'Match ' || m.match_id::TEXT
    )
FROM teams home, teams away
WHERE home.team_id = m.home_team_id
  AND away.team_id = m.away_team_id;

UPDATE matches
SET match_title = 'Match ' || match_id::TEXT
WHERE match_title IS NULL OR match_title = '';

UPDATE tickets t
SET match_title_snapshot = m.match_title,
    stand_name_snapshot = st.stand_name,
    section_name_snapshot = sec.section_name,
    row_label_snapshot = sr.row_label,
    seat_number_snapshot = seat.seat_number,
    seat_code_snapshot = seat.seat_code
FROM matches m, seats seat, seat_rows sr, sections sec, stands st
WHERE t.match_id = m.match_id
  AND t.seat_id = seat.seat_id
  AND seat.row_id = sr.row_id
  AND sr.section_id = sec.section_id
  AND sec.stand_id = st.stand_id;

UPDATE sections sec
SET stand_id = target.stand_id,
    ticket_class_id = target.ticket_class_id,
    section_name = target.stand_name || ' ' || target.class_name || ' Section 01',
    section_number = 1,
    zone_name = target.class_name,
    display_order = target.class_order,
    total_capacity = target.section_capacity
FROM _layout_sections target
WHERE sec.section_id = target.section_id;

UPDATE seats SET seat_code = 'MIG-' || seat_id::TEXT;

UPDATE seats seat
SET row_id = layout.row_id,
    seat_number = layout.seat_number,
    seat_code = layout.seat_code,
    display_order = layout.seat_number
FROM _seat_layout layout
WHERE seat.seat_id = layout.seat_id;

UPDATE seat_rows sr
SET section_id = layout.section_id,
    row_label = layout.row_label,
    display_order = layout.row_order
FROM _layout_rows layout
WHERE sr.row_id = layout.row_id;

DELETE FROM seat_rows
WHERE row_id NOT IN (SELECT row_id FROM _layout_rows);

DELETE FROM sections
WHERE section_id NOT IN (SELECT section_id FROM _layout_sections);

UPDATE stands SET total_capacity = 1250;

ALTER TABLE sections
    ADD CONSTRAINT sections_total_capacity_check CHECK (total_capacity > 0),
    ADD CONSTRAINT sections_stand_id_section_name_key UNIQUE (stand_id, section_name),
    ADD CONSTRAINT sections_stand_id_ticket_class_id_section_number_key
        UNIQUE (stand_id, ticket_class_id, section_number);

ALTER TABLE seat_rows
    ADD CONSTRAINT seat_rows_section_id_row_label_key UNIQUE (section_id, row_label),
    ADD CONSTRAINT seat_rows_section_id_display_order_key UNIQUE (section_id, display_order),
    ADD CONSTRAINT seat_rows_row_label_check CHECK (row_label BETWEEN 'A' AND 'T');

ALTER TABLE seats
    ADD CONSTRAINT seats_row_id_seat_number_key UNIQUE (row_id, seat_number),
    ADD CONSTRAINT seats_seat_number_check CHECK (seat_number BETWEEN 1 AND 38);

DO $$
DECLARE
    sections_count INTEGER;
    rows_count INTEGER;
    seats_count INTEGER;
BEGIN
    SELECT count(*) INTO sections_count FROM sections;
    SELECT count(*) INTO rows_count FROM seat_rows;
    SELECT count(*) INTO seats_count FROM seats;

    IF sections_count <> 32 OR rows_count <> 640 OR seats_count <> 10000
       OR (SELECT count(*) FROM stands WHERE total_capacity = 1250) <> 8 THEN
        RAISE EXCEPTION
            'Stadium layout migration failed: sections %, rows %, seats %',
            sections_count, rows_count, seats_count;
    END IF;

    IF EXISTS (
        SELECT 1
        FROM (VALUES
            ('VVIP', 1000),
            ('VIP', 1000),
            ('Premium', 2000),
            ('Regular', 6000)
        ) expected(class_name, expected_seats)
        LEFT JOIN (
            SELECT tc.class_name, count(*) AS seat_count
            FROM seats seat
            JOIN seat_rows sr ON sr.row_id = seat.row_id
            JOIN sections sec ON sec.section_id = sr.section_id
            JOIN ticket_classes tc ON tc.ticket_class_id = sec.ticket_class_id
            GROUP BY tc.class_name
        ) actual ON actual.class_name = expected.class_name
        WHERE actual.seat_count IS DISTINCT FROM expected.expected_seats
    ) THEN
        RAISE EXCEPTION 'Stadium layout migration failed: class seat totals changed';
    END IF;
END $$;
