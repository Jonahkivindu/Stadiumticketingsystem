package com.stadium_ticketing.controller;

import com.stadium_ticketing.dto.request.SeatStatusRequest;
import com.stadium_ticketing.service.AuditService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin")
@PreAuthorize("hasAnyRole('STADIUM_ADMIN', 'TICKETING_MANAGER', 'SUPER_ADMIN')")
public class AdminLayoutController {
    private final JdbcTemplate jdbc;
    private final AuditService audit;

    public AdminLayoutController(JdbcTemplate jdbc, AuditService audit) {
        this.jdbc = jdbc;
        this.audit = audit;
    }

    @GetMapping("/stands")
    public List<Map<String, Object>> stands() {
        return jdbc.queryForList("""
                SELECT s.stand_id AS "standId", s.stand_name AS name, s.stand_code AS code,
                       s.total_capacity AS capacity, s.active,
                       COUNT(DISTINCT sec.section_id) AS "sectionCount"
                FROM stands s LEFT JOIN sections sec ON sec.stand_id = s.stand_id
                GROUP BY s.stand_id ORDER BY s.display_order
                """);
    }

    @GetMapping("/sections")
    public List<Map<String, Object>> sections(@RequestParam(required = false) Long standId) {
        return jdbc.queryForList("""
                SELECT sec.section_id AS "sectionId", sec.section_name AS name,
                       sec.section_number AS "sectionNumber", sec.zone_name AS zone,
                       sec.total_capacity AS capacity, st.stand_id AS "standId",
                       st.stand_name AS "standName", tc.ticket_class_id AS "ticketClassId",
                       tc.class_name AS "ticketClass"
                FROM sections sec
                JOIN stands st ON st.stand_id = sec.stand_id
                JOIN ticket_classes tc ON tc.ticket_class_id = sec.ticket_class_id
                WHERE (CAST(? AS BIGINT) IS NULL OR st.stand_id = ?)
                ORDER BY st.display_order, sec.display_order
                """, standId, standId);
    }

    @GetMapping("/seats")
    public List<Map<String, Object>> seats(@RequestParam(required = false) Long sectionId) {
        return jdbc.queryForList("""
                SELECT seat.seat_id AS "seatId", seat.seat_code AS "seatCode",
                       seat.seat_number AS "seatNumber", seat.seat_status AS status,
                       sr.row_label AS "rowLabel", sec.section_id AS "sectionId",
                       sec.section_name AS "sectionName", st.stand_name AS "standName"
                FROM seats seat
                JOIN seat_rows sr ON sr.row_id = seat.row_id
                JOIN sections sec ON sec.section_id = sr.section_id
                JOIN stands st ON st.stand_id = sec.stand_id
                WHERE (CAST(? AS BIGINT) IS NULL OR sec.section_id = ?)
                ORDER BY st.display_order, sec.display_order, sr.display_order, seat.display_order
                """, sectionId, sectionId);
    }

    @GetMapping("/ticket-classes")
    public List<Map<String, Object>> ticketClasses() {
        return jdbc.queryForList("""
                SELECT ticket_class_id AS "ticketClassId", class_name AS name,
                       description, physical_capacity AS capacity, active
                FROM ticket_classes ORDER BY ticket_class_id
                """);
    }

    @PatchMapping("/seats/{id}/status")
    @Transactional
    public Map<String, Object> updateSeatStatus(
            @PathVariable Long id, @Valid @RequestBody SeatStatusRequest request) {
        List<Long> lockedSeats = jdbc.queryForList(
                "SELECT seat_id FROM seats WHERE seat_id = ? FOR UPDATE", Long.class, id);
        if (lockedSeats.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "SEAT_NOT_FOUND");
        }
        if ("UNAVAILABLE".equals(request.status())) {
            Integer claimed = jdbc.queryForObject("""
                    SELECT count(*) FROM match_seat_inventory
                    WHERE seat_id = ? AND inventory_status IN ('HELD', 'BOOKED')
                    """, Integer.class, id);
            if (claimed != null && claimed > 0) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "SEAT_HAS_ACTIVE_RESERVATIONS");
            }
        }
        jdbc.update("UPDATE seats SET seat_status = ? WHERE seat_id = ?", request.status(), id);
        String inventoryStatus = "UNAVAILABLE".equals(request.status()) ? "UNAVAILABLE" : "AVAILABLE";
        jdbc.update("""
                UPDATE match_seat_inventory SET inventory_status = ?, hold_expires_at = NULL,
                    updated_at = CURRENT_TIMESTAMP
                WHERE seat_id = ? AND inventory_status IN ('AVAILABLE', 'UNAVAILABLE')
                """, inventoryStatus, id);
        audit.recordCurrentUser("SEAT_STATUS_UPDATED", "SEAT", id,
                "Seat status changed to " + request.status());
        return Map.of("seatId", id, "status", request.status());
    }
}
