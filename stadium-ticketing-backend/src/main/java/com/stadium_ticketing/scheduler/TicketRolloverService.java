package com.stadium_ticketing.scheduler;

import com.stadium_ticketing.entity.Ticket;
import com.stadium_ticketing.repository.TicketRepository;
import com.stadium_ticketing.service.AuditService;
import com.stadium_ticketing.service.TicketWalletService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;

@Component
public class TicketRolloverService {
    private static final ZoneId STADIUM_TIME_ZONE = ZoneId.of("Africa/Nairobi");

    private final JdbcTemplate jdbc;
    private final TicketRepository tickets;
    private final TicketWalletService wallet;
    private final AuditService audit;

    public TicketRolloverService(JdbcTemplate jdbc, TicketRepository tickets,
                                 TicketWalletService wallet, AuditService audit) {
        this.jdbc = jdbc;
        this.tickets = tickets;
        this.wallet = wallet;
        this.audit = audit;
    }

    @Scheduled(fixedDelayString = "${app.ticket-rollover.delay-ms:60000}")
    @Transactional
    public void processEligibleRollovers() {
        recoverCancelledDestinations();

        List<Long> eligibleTickets = jdbc.query("""
                SELECT ticket.ticket_id
                FROM tickets ticket
                JOIN matches source_match ON source_match.match_id = ticket.match_id
                WHERE ticket.ticket_status = 'VALID'
                  AND ticket.scanned_at IS NULL
                  AND source_match.match_status = 'COMPLETED'
                  AND (CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Nairobi')::DATE
                      > (source_match.kickoff_at AT TIME ZONE 'Africa/Nairobi')::DATE
                  AND NOT EXISTS (
                      SELECT 1 FROM ticket_rollovers rollover
                      WHERE rollover.source_ticket_id = ticket.ticket_id
                  )
                  AND NOT EXISTS (
                      SELECT 1 FROM payment_refunds refund
                      WHERE refund.ticket_id = ticket.ticket_id
                        AND refund.refund_status IN ('REQUESTED', 'PROCESSING', 'COMPLETED')
                  )
                ORDER BY ticket.ticket_id
                LIMIT 500
                """, (rs, rowNum) -> rs.getLong(1));
        for (Long ticketId : eligibleTickets) {
            createPendingRollover(ticketId);
        }

        List<Long> pendingRollovers = jdbc.query("""
                SELECT rollover.rollover_id
                FROM ticket_rollovers rollover
                JOIN matches source_match ON source_match.match_id = rollover.source_match_id
                WHERE rollover.rollover_status = 'PENDING'
                  AND source_match.match_status = 'COMPLETED'
                  AND (CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Nairobi')::DATE
                      > (source_match.kickoff_at AT TIME ZONE 'Africa/Nairobi')::DATE
                ORDER BY rollover.created_at, rollover.rollover_id
                LIMIT 500
                FOR UPDATE OF rollover SKIP LOCKED
                """, (rs, rowNum) -> rs.getLong(1));
        for (Long rolloverId : pendingRollovers) {
            processPendingRollover(rolloverId);
        }

        jdbc.update("""
                UPDATE ticket_rollovers rollover
                SET rollover_status = 'CANCELLED', processed_at = CURRENT_TIMESTAMP
                FROM matches source_match
                WHERE source_match.match_id = rollover.source_match_id
                  AND rollover.rollover_status = 'PENDING'
                  AND source_match.match_status = 'CANCELLED'
                """);
        jdbc.update("""
                UPDATE tickets ticket
                SET ticket_status = 'CANCELLED'
                FROM ticket_rollovers rollover, matches source_match
                WHERE rollover.source_ticket_id = ticket.ticket_id
                  AND source_match.match_id = rollover.source_match_id
                  AND rollover.rollover_status = 'CANCELLED'
                  AND ticket.ticket_status = 'ROLLOVER_PENDING'
                """);
    }

    private void recoverCancelledDestinations() {
        List<CancelledDestination> cancelled = jdbc.query("""
                SELECT rollover.rollover_id, rollover.source_ticket_id,
                       rollover.destination_match_id, rollover.credit_lot_id
                FROM ticket_rollovers rollover
                JOIN matches destination ON destination.match_id = rollover.destination_match_id
                JOIN ticket_wallet_credit_lots lot ON lot.credit_lot_id = rollover.credit_lot_id
                WHERE rollover.rollover_status = 'CREDITED'
                  AND destination.match_status = 'CANCELLED'
                  AND lot.reserved_amount = 0
                  AND lot.available_amount + lot.expired_amount > 0
                  AND NOT EXISTS (
                      SELECT 1 FROM ticket_wallet_holds hold
                      WHERE hold.credit_lot_id = lot.credit_lot_id
                        AND hold.hold_status = 'RESERVED'
                  )
                ORDER BY rollover.rollover_id
                LIMIT 500
                FOR UPDATE OF rollover, lot SKIP LOCKED
                """, (rs, rowNum) -> new CancelledDestination(
                rs.getLong("rollover_id"), rs.getLong("source_ticket_id"),
                rs.getLong("destination_match_id"), rs.getLong("credit_lot_id")));

        for (CancelledDestination rollover : cancelled) {
            wallet.requeueCancelledRolloverCredit(rollover.creditLotId(), rollover.rolloverId());
            jdbc.update("""
                    UPDATE ticket_rollovers
                    SET destination_match_id = NULL, destination_ticket_class_id = NULL,
                        rollover_status = 'PENDING', processed_at = CURRENT_TIMESTAMP
                    WHERE rollover_id = ? AND rollover_status = 'CREDITED'
                    """, rollover.rolloverId());
            jdbc.update("""
                    UPDATE tickets SET ticket_status = 'ROLLOVER_PENDING'
                    WHERE ticket_id = ? AND ticket_status = 'ROLLED_OVER'
                    """, rollover.sourceTicketId());
            audit.record(null, "TICKET_ROLLOVER_DESTINATION_CANCELLED", "TICKET_ROLLOVER",
                    rollover.rolloverId(), "Destination match " + rollover.destinationMatchId()
                            + " was cancelled; the existing credit returned to pending rollover", null);
        }
    }

    private void createPendingRollover(Long ticketId) {
        Ticket ticket = tickets.findForUpdateById(ticketId).orElse(null);
        if (ticket == null) {
            return;
        }
        Boolean currentlyEligible = jdbc.queryForObject("""
                SELECT ticket.ticket_status = 'VALID'
                   AND ticket.scanned_at IS NULL
                   AND source_match.match_status = 'COMPLETED'
                FROM tickets ticket
                JOIN matches source_match ON source_match.match_id = ticket.match_id
                WHERE ticket.ticket_id = ?
                FOR UPDATE OF ticket, source_match
                """, Boolean.class, ticketId);
        if (!Boolean.TRUE.equals(currentlyEligible)) {
            return;
        }
        jdbc.update("""
                INSERT INTO ticket_rollovers
                    (source_ticket_id, customer_id, source_match_id, source_ticket_class_id,
                     rollover_status, original_value)
                VALUES (?, ?, ?, ?, 'PENDING', ?)
                ON CONFLICT (source_ticket_id) DO NOTHING
                """, ticket.getId(), ticket.getCustomer().getId(), ticket.getMatch().getId(),
                ticket.getTicketClass().getId(), ticket.getFinalPrice());
        ticket.setStatus("ROLLOVER_PENDING");
        audit.record(null, "TICKET_ROLLOVER_PENDING", "TICKET", ticketId,
                "Unused ticket is awaiting the next eligible published match", null);
    }

    private void processPendingRollover(Long rolloverId) {
        List<RolloverSource> sources = jdbc.query("""
                SELECT rollover.rollover_id, rollover.source_ticket_id, rollover.customer_id,
                       rollover.source_match_id, rollover.source_ticket_class_id,
                       rollover.original_value, rollover.credit_lot_id, source_match.kickoff_at
                FROM ticket_rollovers rollover
                JOIN matches source_match ON source_match.match_id = rollover.source_match_id
                WHERE rollover.rollover_id = ? AND rollover.rollover_status = 'PENDING'
                FOR UPDATE OF rollover
                """, (rs, rowNum) -> new RolloverSource(
                rs.getLong("rollover_id"), rs.getLong("source_ticket_id"),
                rs.getLong("customer_id"), rs.getLong("source_match_id"),
                rs.getLong("source_ticket_class_id"), rs.getBigDecimal("original_value"),
                (Long) rs.getObject("credit_lot_id"),
                rs.getObject("kickoff_at", OffsetDateTime.class)), rolloverId);
        if (sources.isEmpty()) {
            return;
        }
        RolloverSource source = sources.get(0);
        OffsetDateTime firstEligibleKickoff = source.kickoffAt().atZoneSameInstant(STADIUM_TIME_ZONE)
                .toLocalDate().plusDays(1).atStartOfDay(STADIUM_TIME_ZONE).toOffsetDateTime();
        List<RolloverDestination> destinations = jdbc.query("""
                WITH eligible_classes AS (
                    SELECT candidate_match.match_id, candidate_match.kickoff_at,
                           price.ticket_class_id, price.price
                    FROM matches candidate_match
                    JOIN match_ticket_prices price
                      ON price.match_id = candidate_match.match_id AND price.active = TRUE
                    WHERE candidate_match.publication_status = 'PUBLISHED'
                      AND candidate_match.match_status = 'SCHEDULED'
                      AND candidate_match.kickoff_at >= ?
                      AND candidate_match.kickoff_at > CURRENT_TIMESTAMP
                      AND (candidate_match.sales_open_at IS NULL
                           OR candidate_match.sales_open_at <= CURRENT_TIMESTAMP)
                      AND (candidate_match.sales_close_at IS NULL
                           OR candidate_match.sales_close_at > CURRENT_TIMESTAMP)
                      AND EXISTS (
                          SELECT 1
                          FROM match_seat_inventory inventory
                          JOIN seats seat ON seat.seat_id = inventory.seat_id
                          JOIN seat_rows row_data ON row_data.row_id = seat.row_id
                          JOIN sections section ON section.section_id = row_data.section_id
                          WHERE inventory.match_id = candidate_match.match_id
                            AND inventory.inventory_status = 'AVAILABLE'
                            AND seat.seat_status = 'ACTIVE'
                            AND section.ticket_class_id = price.ticket_class_id
                      )
                ),
                next_match AS (
                    SELECT match_id, kickoff_at
                    FROM eligible_classes
                    GROUP BY match_id, kickoff_at
                    ORDER BY kickoff_at, match_id
                    LIMIT 1
                )
                SELECT eligible.match_id, eligible.ticket_class_id
                FROM eligible_classes eligible
                JOIN next_match ON next_match.match_id = eligible.match_id
                ORDER BY CASE WHEN eligible.ticket_class_id = ? THEN 0 ELSE 1 END,
                         eligible.price, eligible.ticket_class_id
                LIMIT 1
                """, (rs, rowNum) -> new RolloverDestination(
                rs.getLong("match_id"), rs.getLong("ticket_class_id")),
                firstEligibleKickoff, source.ticketClassId());
        if (destinations.isEmpty()) {
            return;
        }

        RolloverDestination destination = destinations.get(0);
        long creditLotId;
        if (source.creditLotId() == null) {
            creditLotId = wallet.issueRolloverCredit(
                    source.customerId(), source.ticketId(), destination.matchId(),
                    destination.ticketClassId(), source.originalValue());
        } else {
            creditLotId = source.creditLotId();
            wallet.retargetRolloverCredit(creditLotId, destination.matchId(), destination.ticketClassId());
        }
        jdbc.update("""
                UPDATE ticket_rollovers
                SET destination_match_id = ?, destination_ticket_class_id = ?,
                    credit_lot_id = ?, rollover_status = 'CREDITED',
                    processed_at = CURRENT_TIMESTAMP
                WHERE rollover_id = ? AND rollover_status = 'PENDING'
                """, destination.matchId(), destination.ticketClassId(), creditLotId, rolloverId);
        if (source.creditLotId() != null) {
            audit.record(null, "TICKET_ROLLOVER_REASSIGNED", "TICKET_ROLLOVER", rolloverId,
                    "Existing rollover credit reassigned to match " + destination.matchId()
                            + " and ticket class " + destination.ticketClassId(), null);
        }
        tickets.findForUpdateById(source.ticketId()).ifPresent(ticket -> {
            ticket.setStatus("ROLLED_OVER");
            audit.record(null, "TICKET_ROLLED_OVER", "TICKET", ticket.getId(),
                    "Unused ticket value credited for the next eligible match", null);
        });
    }

    private record RolloverSource(Long rolloverId, Long ticketId, Long customerId,
                                  Long sourceMatchId, Long ticketClassId,
                                  java.math.BigDecimal originalValue, Long creditLotId,
                                  OffsetDateTime kickoffAt) {}

    private record RolloverDestination(Long matchId, Long ticketClassId) {}
    private record CancelledDestination(Long rolloverId, Long sourceTicketId,
                                        Long destinationMatchId, Long creditLotId) {}
}
