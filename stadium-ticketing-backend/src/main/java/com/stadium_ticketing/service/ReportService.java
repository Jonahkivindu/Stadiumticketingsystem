package com.stadium_ticketing.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.security.access.prepost.PreAuthorize;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class ReportService {
    private final JdbcTemplate jdbc;

    public ReportService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @PreAuthorize("hasAnyRole('REPORTING_OFFICER', 'FINANCE_OFFICER', 'SUPER_ADMIN')")
    public Map<String, Object> summary() {
        Map<String, Object> report = new LinkedHashMap<>();
        report.put("customers", scalar("SELECT count(*) FROM app_users WHERE account_type = 'CUSTOMER'"));
        report.put("matches", scalar("SELECT count(*) FROM matches"));
        report.put("issuedTickets", scalar("SELECT count(*) FROM tickets"));
        report.put("ticketsSold", scalar("SELECT count(*) FROM tickets"));
        report.put("validTickets", scalar("""
                SELECT count(*) FROM tickets ticket
                JOIN matches event ON event.match_id = ticket.match_id
                WHERE ticket.ticket_status = 'VALID' AND event.match_status = 'SCHEDULED'
                """));
        report.put("validStatusTicketsOnInactiveMatches", scalar("""
                SELECT count(*) FROM tickets ticket
                JOIN matches event ON event.match_id = ticket.match_id
                WHERE ticket.ticket_status = 'VALID' AND event.match_status <> 'SCHEDULED'
                """));
        report.put("usedTickets", scalar("SELECT count(*) FROM tickets WHERE ticket_status = 'USED'"));
        report.put("cancelledTickets", scalar("SELECT count(*) FROM tickets WHERE ticket_status = 'CANCELLED'"));
        report.put("refundedTickets", scalar("SELECT count(*) FROM tickets WHERE ticket_status = 'REFUNDED'"));
        report.put("refundPendingTickets",
                scalar("SELECT count(*) FROM tickets WHERE ticket_status = 'REFUND_PENDING'"));
        report.put("ticketsScanned", scalar("SELECT count(*) FROM tickets WHERE ticket_status = 'USED'"));
        report.put("pendingPayments", scalar("SELECT count(*) FROM payments WHERE payment_status = 'PENDING'"));
        report.put("failedPayments", scalar("SELECT count(*) FROM payments WHERE payment_status = 'FAILED'"));
        BigDecimal grossPayments = jdbc.queryForObject(
                "SELECT coalesce(sum(amount), 0) FROM payments WHERE payment_status = 'SUCCESSFUL'",
                BigDecimal.class);
        BigDecimal completedRefunds = completedRefundValue();
        report.put("grossSuccessfulPaymentsKes", grossPayments);
        report.put("completedRefundsKes", completedRefunds);
        report.put("revenueKes", grossPayments.subtract(completedRefunds));
        report.put("netRevenueKes", grossPayments.subtract(completedRefunds));
        report.put("seatStatus", jdbc.queryForList("""
                SELECT inventory_status AS status, count(*) AS count
                FROM match_seat_inventory
                GROUP BY inventory_status
                ORDER BY inventory_status
                """));
        report.put("salesByMatch", sales().stream().map(sale -> {
            Map<String, Object> matchSales = new LinkedHashMap<>(sale);
            matchSales.put("ticketsSold", sale.get("issuedTickets"));
            matchSales.put("revenueKes", sale.get("netRevenueKes"));
            return matchSales;
        }).toList());
        return report;
    }

    @PreAuthorize("hasAnyRole('REPORTING_OFFICER', 'FINANCE_OFFICER', 'SUPER_ADMIN')")
    public Map<String, Object> financial() {
        Map<String, Object> gross = jdbc.queryForMap("""
                SELECT count(*) FILTER (WHERE payment_status = 'SUCCESSFUL') AS "successfulPaymentCount",
                       COALESCE(sum(amount) FILTER (WHERE payment_status = 'SUCCESSFUL'), 0)
                           AS "grossSuccessfulPaymentsKes",
                       COALESCE(sum(mpesa_amount) FILTER (WHERE payment_status = 'SUCCESSFUL'), 0)
                           AS "grossMpesaCollectionsKes",
                       COALESCE(sum(wallet_amount) FILTER (WHERE payment_status = 'SUCCESSFUL'), 0)
                           AS "grossWalletContributionsKes",
                       COALESCE(sum(points_value) FILTER (WHERE payment_status = 'SUCCESSFUL'), 0)
                           AS "grossLoyaltyContributionsKes"
                FROM payments
                """);
        Map<String, Object> refunds = jdbc.queryForMap("""
                SELECT count(*) AS "completedRefundCount",
                       COALESCE(sum(refund.refund_amount), 0) AS "completedMpesaRefundsKes",
                       COALESCE(sum(refund.wallet_amount_to_return), 0)
                           AS "completedWalletRefundCreditsKes",
                       COALESCE(sum(CASE WHEN refund.points_to_return > 0
                                         THEN payment.points_value ELSE 0 END), 0)
                           AS "completedLoyaltyValueReturnsKes",
                       COALESCE(sum(refund.refund_amount + refund.wallet_amount_to_return
                           + CASE WHEN refund.points_to_return > 0
                                  THEN payment.points_value ELSE 0 END), 0)
                           AS "completedRefundsKes"
                FROM payment_refunds refund
                JOIN payments payment ON payment.payment_id = refund.payment_id
                WHERE refund.refund_status = 'COMPLETED'
                """);
        BigDecimal grossValue = (BigDecimal) gross.get("grossSuccessfulPaymentsKes");
        BigDecimal refundedValue = (BigDecimal) refunds.get("completedRefundsKes");
        BigDecimal mpesaCollected = (BigDecimal) gross.get("grossMpesaCollectionsKes");
        BigDecimal mpesaRefunded = (BigDecimal) refunds.get("completedMpesaRefundsKes");

        Map<String, Object> report = new LinkedHashMap<>();
        report.putAll(gross);
        report.putAll(refunds);
        report.put("netRevenueKes", grossValue.subtract(refundedValue));
        report.put("netMpesaCollectionsKes", mpesaCollected.subtract(mpesaRefunded));
        report.put("currency", "KES");
        return report;
    }

    @PreAuthorize("hasAnyRole('REPORTING_OFFICER', 'FINANCE_OFFICER', 'SUPER_ADMIN')")
    public java.util.List<Map<String, Object>> sales() {
        return jdbc.queryForList("""
                WITH ticket_metrics AS (
                    SELECT ticket.match_id,
                           count(*) AS issued_tickets,
                           count(*) FILTER (WHERE ticket.ticket_status = 'VALID'
                               AND event.match_status = 'SCHEDULED') AS valid_tickets,
                           count(*) FILTER (WHERE ticket.ticket_status = 'VALID'
                               AND event.match_status <> 'SCHEDULED') AS inactive_match_valid_status_tickets,
                           count(*) FILTER (WHERE ticket.ticket_status = 'USED') AS used_tickets,
                           count(*) FILTER (WHERE ticket.ticket_status = 'CANCELLED') AS cancelled_tickets,
                           count(*) FILTER (WHERE ticket.ticket_status = 'REFUNDED') AS refunded_tickets,
                           count(*) FILTER (WHERE ticket.ticket_status = 'REFUND_PENDING')
                               AS refund_pending_tickets,
                           count(*) FILTER (WHERE ticket.ticket_status = 'EXPIRED') AS expired_tickets,
                           count(*) FILTER (WHERE ticket.ticket_status = 'ROLLOVER_PENDING')
                               AS rollover_pending_tickets,
                           count(*) FILTER (WHERE ticket.ticket_status = 'ROLLED_OVER') AS rolled_over_tickets,
                           COALESCE(sum(ticket.final_price), 0) AS issued_ticket_value_kes
                    FROM tickets ticket
                    JOIN matches event ON event.match_id = ticket.match_id
                    GROUP BY ticket.match_id
                ),
                booking_metrics AS (
                    SELECT match_id,
                           count(*) FILTER (WHERE reservation_status = 'CONFIRMED')
                               AS confirmed_bookings,
                           count(*) FILTER (WHERE reservation_status = 'CANCELLED')
                               AS cancelled_bookings,
                           count(*) FILTER (WHERE reservation_status = 'EXPIRED')
                               AS expired_bookings
                    FROM reservations
                    GROUP BY match_id
                ),
                payment_metrics AS (
                    SELECT reservation.match_id,
                           COALESCE(sum(payment.amount), 0) AS gross_payments_kes,
                           COALESCE(sum(refund.refund_amount + refund.wallet_amount_to_return
                               + CASE WHEN refund.points_to_return > 0
                                      THEN payment.points_value ELSE 0 END)
                               FILTER (WHERE refund.refund_status = 'COMPLETED'), 0)
                               AS completed_refunds_kes
                    FROM payments payment
                    JOIN reservations reservation ON reservation.reservation_id = payment.reservation_id
                    LEFT JOIN payment_refunds refund ON refund.payment_id = payment.payment_id
                    WHERE payment.payment_status = 'SUCCESSFUL'
                    GROUP BY reservation.match_id
                )
                SELECT event.match_id AS "matchId", event.match_title AS "matchTitle",
                       COALESCE(bookings.confirmed_bookings, 0) AS "confirmedBookings",
                       COALESCE(bookings.cancelled_bookings, 0) AS "cancelledBookings",
                       COALESCE(bookings.expired_bookings, 0) AS "expiredBookings",
                       COALESCE(tickets.issued_tickets, 0) AS "issuedTickets",
                       COALESCE(tickets.valid_tickets, 0) AS "validTickets",
                       COALESCE(tickets.inactive_match_valid_status_tickets, 0)
                           AS "validStatusTicketsOnInactiveMatches",
                       COALESCE(tickets.used_tickets, 0) AS "usedTickets",
                       COALESCE(tickets.cancelled_tickets, 0) AS "cancelledTickets",
                       COALESCE(tickets.refund_pending_tickets, 0) AS "refundPendingTickets",
                       COALESCE(tickets.refunded_tickets, 0) AS "refundedTickets",
                       COALESCE(tickets.expired_tickets, 0) AS "expiredTickets",
                       COALESCE(tickets.rollover_pending_tickets, 0) AS "rolloverPendingTickets",
                       COALESCE(tickets.rolled_over_tickets, 0) AS "rolledOverTickets",
                       COALESCE(tickets.issued_ticket_value_kes, 0) AS "issuedTicketValueKes",
                       COALESCE(payment.gross_payments_kes, 0) AS "grossSuccessfulPaymentsKes",
                       COALESCE(payment.completed_refunds_kes, 0) AS "completedRefundsKes",
                       COALESCE(payment.gross_payments_kes - payment.completed_refunds_kes, 0)
                           AS "netRevenueKes"
                FROM matches event
                LEFT JOIN ticket_metrics tickets ON tickets.match_id = event.match_id
                LEFT JOIN booking_metrics bookings ON bookings.match_id = event.match_id
                LEFT JOIN payment_metrics payment ON payment.match_id = event.match_id
                ORDER BY event.kickoff_at DESC, event.match_id DESC
                """);
    }

    @PreAuthorize("hasAnyRole('REPORTING_OFFICER', 'FINANCE_OFFICER', 'SUPER_ADMIN')")
    public java.util.List<Map<String, Object>> attendance() {
        return jdbc.queryForList("""
                WITH scan_metrics AS (
                    SELECT match_id,
                           count(*) AS scan_count,
                           count(*) FILTER (WHERE scan_result = 'VALID') AS validated_scan_count,
                           count(DISTINCT CASE WHEN scan_result = 'VALID' THEN ticket_id END)
                               AS validated_attendance,
                           count(*) FILTER (WHERE scan_result = 'ALREADY_USED')
                               AS duplicate_scan_count,
                           count(*) FILTER (WHERE scan_result <> 'VALID') AS denied_scan_count
                    FROM ticket_scans
                    WHERE match_id IS NOT NULL
                    GROUP BY match_id
                ),
                used_ticket_metrics AS (
                    SELECT match_id, count(*) AS used_ticket_count
                    FROM tickets
                    WHERE ticket_status = 'USED'
                    GROUP BY match_id
                )
                SELECT event.match_id AS "matchId", event.match_title AS "matchTitle",
                       COALESCE(used.used_ticket_count, 0) AS "usedTickets",
                       COALESCE(scans.validated_attendance, 0) AS "validatedAttendance",
                       COALESCE(scans.scan_count, 0) AS "scanCount",
                       COALESCE(scans.validated_scan_count, 0) AS "validatedScanCount",
                       COALESCE(scans.duplicate_scan_count, 0) AS "duplicateScanCount",
                       COALESCE(scans.denied_scan_count, 0) AS "deniedScanCount"
                FROM matches event
                LEFT JOIN scan_metrics scans ON scans.match_id = event.match_id
                LEFT JOIN used_ticket_metrics used ON used.match_id = event.match_id
                ORDER BY event.kickoff_at DESC, event.match_id DESC
                """);
    }

    @PreAuthorize("hasAnyRole('REPORTING_OFFICER', 'FINANCE_OFFICER', 'SUPER_ADMIN')")
    public java.util.List<Map<String, Object>> refunds() {
        return jdbc.queryForList("""
                SELECT refund.refund_status AS status,
                       count(*) AS "refundCount",
                       COALESCE(sum(refund.refund_amount), 0) AS "mpesaAmountKes",
                       COALESCE(sum(refund.wallet_amount_to_return), 0) AS "walletCreditAmountKes",
                       COALESCE(sum(refund.points_to_return), 0) AS "loyaltyPointsReturned",
                       COALESCE(sum(CASE WHEN refund.points_to_return > 0
                                         THEN payment.points_value ELSE 0 END), 0)
                           AS "loyaltyValueReturnedKes",
                       COALESCE(sum(refund.refund_amount + refund.wallet_amount_to_return
                           + CASE WHEN refund.points_to_return > 0
                                  THEN payment.points_value ELSE 0 END), 0)
                           AS "totalRefundValueKes"
                FROM payment_refunds refund
                JOIN payments payment ON payment.payment_id = refund.payment_id
                GROUP BY refund.refund_status
                ORDER BY refund.refund_status
                """);
    }

    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    public Map<String, Object> wallets() {
        Map<String, Object> balances = jdbc.queryForMap("""
                SELECT count(DISTINCT account.wallet_account_id) AS "walletAccounts",
                       COALESCE(sum(CASE WHEN lot.expires_at > CURRENT_TIMESTAMP
                                         THEN lot.available_amount ELSE 0 END), 0)
                           AS "availableCreditsKes",
                       COALESCE(sum(lot.reserved_amount), 0) AS "reservedCreditsKes",
                       COALESCE(sum(lot.spent_amount), 0) AS "spentCreditsKes",
                       COALESCE(sum(lot.adjusted_amount), 0) AS "adjustedCreditsKes",
                       COALESCE(sum(lot.expired_amount + CASE
                           WHEN lot.expires_at <= CURRENT_TIMESTAMP THEN lot.available_amount ELSE 0 END), 0)
                           AS "expiredCreditsKes",
                       COALESCE(sum(lot.transferred_amount), 0) AS "transferredCreditsKes"
                FROM ticket_wallet_accounts account
                LEFT JOIN ticket_wallet_credit_lots lot
                  ON lot.wallet_account_id = account.wallet_account_id
                """);
        Map<String, Object> report = new LinkedHashMap<>();
        report.putAll(balances);
        report.put("creditLotsBySource", jdbc.queryForList("""
                SELECT credit_source AS source, count(*) AS "creditLotCount",
                       COALESCE(sum(original_amount), 0) AS "issuedValueKes",
                       COALESCE(sum(CASE WHEN expires_at > CURRENT_TIMESTAMP
                                         THEN available_amount ELSE 0 END), 0) AS "availableValueKes",
                       COALESCE(sum(reserved_amount), 0) AS "reservedValueKes",
                       COALESCE(sum(spent_amount), 0) AS "spentValueKes",
                       COALESCE(sum(expired_amount + CASE WHEN expires_at <= CURRENT_TIMESTAMP
                           THEN available_amount ELSE 0 END), 0) AS "expiredValueKes"
                FROM ticket_wallet_credit_lots
                GROUP BY credit_source
                ORDER BY credit_source
                """));
        report.put("transactionsByType", jdbc.queryForList("""
                SELECT transaction_type AS type, count(*) AS "transactionCount",
                       COALESCE(sum(amount), 0) AS "transactionAmountKes"
                FROM ticket_wallet_transactions
                GROUP BY transaction_type
                ORDER BY transaction_type
                """));
        report.put("recentTransactions", jdbc.queryForList("""
                SELECT account.customer_id AS "customerId",
                       wallet_tx.wallet_transaction_id AS "transactionId",
                       wallet_tx.transaction_type AS type, wallet_tx.amount,
                       wallet_tx.source, wallet_tx.reference_type AS "referenceType",
                       wallet_tx.reference_id AS "referenceId",
                       wallet_tx.external_reference AS "externalReference",
                       wallet_tx.reason, wallet_tx.created_at AS "createdAt"
                FROM ticket_wallet_transactions wallet_tx
                JOIN ticket_wallet_accounts account
                  ON account.wallet_account_id = wallet_tx.wallet_account_id
                ORDER BY wallet_tx.created_at DESC, wallet_tx.wallet_transaction_id DESC
                LIMIT 1000
                """));
        report.put("currency", "KES");
        return report;
    }

    private BigDecimal completedRefundValue() {
        BigDecimal result = jdbc.queryForObject("""
                SELECT COALESCE(sum(refund.refund_amount + refund.wallet_amount_to_return
                    + CASE WHEN refund.points_to_return > 0
                           THEN payment.points_value ELSE 0 END), 0)
                FROM payment_refunds refund
                JOIN payments payment ON payment.payment_id = refund.payment_id
                WHERE refund.refund_status = 'COMPLETED'
                """, BigDecimal.class);
        return result == null ? BigDecimal.ZERO : result;
    }

    private long scalar(String sql) {
        Long result = jdbc.queryForObject(sql, Long.class);
        return result == null ? 0L : result;
    }
}
