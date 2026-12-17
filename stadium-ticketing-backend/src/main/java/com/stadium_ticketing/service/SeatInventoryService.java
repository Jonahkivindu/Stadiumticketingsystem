package com.stadium_ticketing.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class SeatInventoryService {
    private final JdbcTemplate jdbc;

    public SeatInventoryService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<Map<String, Object>> stands(Long matchId) {
        return jdbc.queryForList("""
                SELECT st.stand_id AS "standId", st.stand_name AS "standName",
                       st.stand_code AS "standCode", st.display_order AS "displayOrder",
                       count(msi.inventory_id) AS total,
                       count(*) FILTER (WHERE msi.inventory_status = 'AVAILABLE') AS available,
                       count(*) FILTER (WHERE msi.inventory_status = 'HELD') AS held,
                       count(*) FILTER (WHERE msi.inventory_status = 'BOOKED') AS booked,
                       count(*) FILTER (WHERE msi.inventory_status = 'UNAVAILABLE') AS unavailable
                FROM stands st
                JOIN sections sec ON sec.stand_id = st.stand_id
                JOIN seat_rows sr ON sr.section_id = sec.section_id
                JOIN seats seat ON seat.row_id = sr.row_id
                LEFT JOIN match_seat_inventory msi ON msi.seat_id = seat.seat_id AND msi.match_id = ?
                GROUP BY st.stand_id, st.stand_name, st.stand_code, st.display_order
                ORDER BY st.display_order
                """, matchId);
    }

    public List<Map<String, Object>> seatMap(Long matchId) {
        return jdbc.queryForList("""
                SELECT st.stand_id AS "standId", st.stand_name AS "standName",
                       tc.class_name AS "ticketClass", sec.section_id AS "sectionId",
                       sec.section_name AS "sectionName", sr.row_label AS "row",
                       seat.seat_id AS "seatId", seat.seat_number AS "seatNumber",
                       seat.seat_code AS "seatCode",
                       COALESCE(msi.inventory_status,
                           CASE WHEN seat.seat_status = 'ACTIVE' THEN 'AVAILABLE' ELSE 'UNAVAILABLE' END) AS status
                FROM seats seat
                JOIN seat_rows sr ON sr.row_id = seat.row_id
                JOIN sections sec ON sec.section_id = sr.section_id
                JOIN stands st ON st.stand_id = sec.stand_id
                JOIN ticket_classes tc ON tc.ticket_class_id = sec.ticket_class_id
                LEFT JOIN match_seat_inventory msi ON msi.seat_id = seat.seat_id AND msi.match_id = ?
                ORDER BY st.display_order, sec.display_order, sr.display_order, seat.display_order
                """, matchId);
    }

    public List<Map<String, Object>> sections(Long matchId, Long standId) {
        return jdbc.queryForList("""
                SELECT sec.section_id AS "sectionId", sec.section_name AS "sectionName",
                       tc.class_name AS "ticketClass", st.stand_name AS "standName",
                       count(seat.seat_id) AS total,
                       count(*) FILTER (WHERE COALESCE(msi.inventory_status, 'AVAILABLE') = 'AVAILABLE') AS available,
                       count(*) FILTER (WHERE msi.inventory_status = 'HELD') AS held,
                       count(*) FILTER (WHERE msi.inventory_status = 'BOOKED') AS booked,
                       count(*) FILTER (WHERE msi.inventory_status = 'UNAVAILABLE') AS unavailable
                FROM sections sec
                JOIN stands st ON st.stand_id = sec.stand_id
                JOIN ticket_classes tc ON tc.ticket_class_id = sec.ticket_class_id
                JOIN seat_rows sr ON sr.section_id = sec.section_id
                JOIN seats seat ON seat.row_id = sr.row_id
                LEFT JOIN match_seat_inventory msi ON msi.seat_id = seat.seat_id AND msi.match_id = ?
                WHERE st.stand_id = ?
                GROUP BY sec.section_id, sec.section_name, sec.display_order, tc.class_name, st.stand_name
                ORDER BY sec.display_order
                """, matchId, standId);
    }

    public List<Map<String, Object>> seats(Long matchId, Long sectionId) {
        return jdbc.queryForList("""
                SELECT seat.seat_id AS "seatId", seat.seat_number AS "seatNumber",
                       seat.seat_code AS "seatCode", sr.row_label AS "row",
                       COALESCE(msi.inventory_status,
                           CASE WHEN seat.seat_status = 'ACTIVE' THEN 'AVAILABLE' ELSE 'UNAVAILABLE' END) AS status
                FROM seats seat
                JOIN seat_rows sr ON sr.row_id = seat.row_id
                LEFT JOIN match_seat_inventory msi ON msi.seat_id = seat.seat_id AND msi.match_id = ?
                WHERE sr.section_id = ?
                ORDER BY sr.display_order, seat.display_order
                """, matchId, sectionId);
    }

    public Map<String, Object> summary(Long matchId) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("matchId", matchId);
        result.put("stands", stands(matchId));
        result.put("ticketClasses", jdbc.queryForList("""
                SELECT tc.ticket_class_id AS "ticketClassId", tc.class_name AS "ticketClass",
                       count(seat.seat_id) AS total,
                       count(*) FILTER (WHERE COALESCE(msi.inventory_status, 'AVAILABLE') = 'AVAILABLE') AS available,
                       count(*) FILTER (WHERE msi.inventory_status = 'HELD') AS held,
                       count(*) FILTER (WHERE msi.inventory_status = 'BOOKED') AS booked,
                       count(*) FILTER (WHERE msi.inventory_status = 'UNAVAILABLE') AS unavailable
                FROM ticket_classes tc
                JOIN sections sec ON sec.ticket_class_id = tc.ticket_class_id
                JOIN seat_rows sr ON sr.section_id = sec.section_id
                JOIN seats seat ON seat.row_id = sr.row_id
                LEFT JOIN match_seat_inventory msi ON msi.seat_id = seat.seat_id AND msi.match_id = ?
                GROUP BY tc.ticket_class_id, tc.class_name
                ORDER BY tc.ticket_class_id
                """, matchId));
        return result;
    }
}
