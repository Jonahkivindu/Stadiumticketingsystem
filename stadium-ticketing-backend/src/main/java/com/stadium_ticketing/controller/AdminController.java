package com.stadium_ticketing.controller;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminController {
    private final JdbcTemplate jdbc;

    public AdminController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/reservations")
    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'CUSTOMER_SUPPORT', 'SUPER_ADMIN')")
    public List<Map<String, Object>> reservations() {
        return jdbc.queryForList("""
                SELECT r.reservation_id AS "reservationId", r.reservation_reference AS "reference",
                       r.reservation_status AS status, r.expires_at AS "expiresAt",
                       r.original_price AS "originalPrice", r.discount_amount AS "discountAmount",
                       r.final_price AS "finalPrice", u.user_id AS "customerId", u.full_name AS "customerName",
                       m.match_id AS "matchId", m.match_title AS "matchTitle", seat.seat_code AS "seatCode"
                FROM reservations r
                JOIN app_users u ON u.user_id = r.customer_id
                JOIN matches m ON m.match_id = r.match_id
                JOIN seats seat ON seat.seat_id = r.seat_id
                ORDER BY r.created_at DESC
                LIMIT 1000
                """);
    }

    @GetMapping("/payments")
    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    public List<Map<String, Object>> payments() {
        return jdbc.queryForList("""
                SELECT p.payment_id AS "paymentId", p.payment_reference AS "reference",
                       p.payment_status AS status, p.payment_method AS method, p.amount,
                       p.wallet_amount AS "walletAmount", p.points_used AS "pointsUsed",
                       p.points_value AS "pointsValue",
                       p.mpesa_amount AS "mpesaAmount", p.mpesa_receipt_number AS "receiptNumber",
                       p.checkout_request_id AS "checkoutRequestId",
                       p.failure_reason AS "failureReason",
                       p.created_at AS "createdAt", u.full_name AS "customerName",
                       m.match_title AS "matchTitle"
                FROM payments p
                JOIN reservations r ON r.reservation_id = p.reservation_id
                JOIN app_users u ON u.user_id = r.customer_id
                JOIN matches m ON m.match_id = r.match_id
                ORDER BY p.created_at DESC
                LIMIT 1000
                """);
    }

    @GetMapping("/tickets")
    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'CUSTOMER_SUPPORT', 'SUPER_ADMIN')")
    public List<Map<String, Object>> tickets() {
        return jdbc.queryForList("""
                SELECT t.ticket_id AS "ticketId", t.ticket_number AS "ticketNumber",
                       t.ticket_status AS status, t.issued_at AS "issuedAt", t.scanned_at AS "scannedAt",
                       t.final_price AS "finalPrice", u.full_name AS "customerName",
                       m.match_title AS "matchTitle", tc.class_name AS "ticketClass",
                       seat.seat_code AS "seatCode"
                FROM tickets t
                JOIN app_users u ON u.user_id = t.customer_id
                JOIN matches m ON m.match_id = t.match_id
                JOIN ticket_classes tc ON tc.ticket_class_id = t.ticket_class_id
                JOIN seats seat ON seat.seat_id = t.seat_id
                ORDER BY t.issued_at DESC
                LIMIT 1000
                """);
    }

    @GetMapping("/audit-logs")
    @PreAuthorize("hasAnyRole('REPORTING_OFFICER', 'FINANCE_OFFICER', 'SUPER_ADMIN')")
    public List<Map<String, Object>> auditLogs() {
        return jdbc.queryForList("""
                SELECT a.audit_id AS "auditId", a.action, a.entity_type AS "entityType",
                       a.entity_id AS "entityId", a.description, a.ip_address AS "ipAddress",
                       a.created_at AS "createdAt", u.full_name AS "userName"
                FROM audit_logs a
                LEFT JOIN app_users u ON u.user_id = a.user_id
                ORDER BY a.created_at DESC
                LIMIT 1000
                """);
    }
}
