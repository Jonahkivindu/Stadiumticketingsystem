package com.stadium_ticketing.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class CustomerDashboardService {
    private final JdbcTemplate jdbc;

    public CustomerDashboardService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Map<String, Object> dashboard(Long customerId) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("ticketCount", jdbc.queryForObject(
                "SELECT count(*) FROM tickets WHERE customer_id = ?", Long.class, customerId));
        result.put("upcomingTicketCount", jdbc.queryForObject("""
                SELECT count(*) FROM tickets t
                JOIN matches m ON m.match_id = t.match_id
                WHERE t.customer_id = ? AND t.ticket_status = 'VALID'
                  AND m.kickoff_at > CURRENT_TIMESTAMP
                """, Long.class, customerId));
        result.put("activeReservationCount", jdbc.queryForObject("""
                SELECT count(*) FROM reservations
                WHERE customer_id = ? AND reservation_status IN ('HELD', 'PAYMENT_PENDING')
                  AND expires_at > CURRENT_TIMESTAMP
                """, Long.class, customerId));
        result.put("loyalty", jdbc.queryForMap("""
                SELECT COALESCE(available_points, 0) AS "availablePoints",
                       COALESCE(reserved_points, 0) AS "reservedPoints"
                FROM (SELECT 1) anchor
                LEFT JOIN loyalty_accounts ON customer_id = ?
                """, customerId));
        result.put("upcomingTickets", jdbc.queryForList("""
                SELECT t.ticket_id AS "ticketId", t.ticket_number AS "ticketNumber",
                       t.ticket_status AS status, m.match_id AS "matchId",
                       m.match_title AS "matchTitle", m.kickoff_at AS "kickoffAt",
                       seat.seat_code AS "seatCode"
                FROM tickets t
                JOIN matches m ON m.match_id = t.match_id
                JOIN seats seat ON seat.seat_id = t.seat_id
                WHERE t.customer_id = ? AND t.ticket_status = 'VALID'
                  AND m.kickoff_at > CURRENT_TIMESTAMP
                ORDER BY m.kickoff_at
                LIMIT 5
                """, customerId));
        return result;
    }
}
