package com.stadium_ticketing.service;

import com.stadium_ticketing.dto.request.WalletAdjustmentRequest;
import com.stadium_ticketing.dto.response.WalletSummaryResponse;
import com.stadium_ticketing.dto.response.WalletTransactionResponse;
import com.stadium_ticketing.entity.AppUser;
import com.stadium_ticketing.entity.Payment;
import com.stadium_ticketing.entity.PaymentRefund;
import com.stadium_ticketing.entity.Reservation;
import com.stadium_ticketing.entity.Ticket;
import com.stadium_ticketing.security.SecurityUser;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;

@Service
public class TicketWalletService {
    private static final int CREDIT_VALID_DAYS = 90;
    private static final BigDecimal ZERO = new BigDecimal("0.00");

    private final JdbcTemplate jdbc;

    public TicketWalletService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional
    public void createAccount(AppUser customer) {
        jdbc.update("""
                INSERT INTO ticket_wallet_accounts (customer_id)
                VALUES (?)
                ON CONFLICT (customer_id) DO NOTHING
                """, customer.getId());
    }

    @Transactional(readOnly = true)
    public WalletSummaryResponse summary(SecurityUser principal) {
        return summary(principal.user().getId());
    }

    private WalletSummaryResponse summary(Long customerId) {
        List<WalletSummaryResponse> results = jdbc.query("""
                SELECT COALESCE(SUM(CASE WHEN lot.expires_at > CURRENT_TIMESTAMP
                                         THEN lot.available_amount ELSE 0 END), 0) AS available,
                       COALESCE(SUM(lot.reserved_amount), 0) AS reserved
                FROM ticket_wallet_accounts account
                LEFT JOIN ticket_wallet_credit_lots lot
                  ON lot.wallet_account_id = account.wallet_account_id
                WHERE account.customer_id = ?
                """, (rs, rowNum) -> new WalletSummaryResponse(
                rs.getBigDecimal("available"), rs.getBigDecimal("reserved"), "KES"), customerId);
        return results.isEmpty()
                ? new WalletSummaryResponse(ZERO, ZERO, "KES") : results.get(0);
    }

    @Transactional(readOnly = true)
    public List<WalletTransactionResponse> transactions(SecurityUser principal) {
        return transactions(principal.user().getId());
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    public WalletSummaryResponse adminSummary(SecurityUser actor, Long customerId) {
        requireFinance(actor);
        return summary(customerId);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    public List<WalletTransactionResponse> adminTransactions(SecurityUser actor, Long customerId) {
        requireFinance(actor);
        return transactions(customerId);
    }

    private List<WalletTransactionResponse> transactions(Long customerId) {
        return jdbc.query("""
                SELECT wallet_tx.wallet_transaction_id, wallet_tx.transaction_type,
                       wallet_tx.amount, wallet_tx.source, wallet_tx.reference_type,
                       wallet_tx.reference_id, wallet_tx.external_reference, wallet_tx.reason,
                       wallet_tx.created_at
                FROM ticket_wallet_transactions wallet_tx
                JOIN ticket_wallet_accounts account
                  ON account.wallet_account_id = wallet_tx.wallet_account_id
                WHERE account.customer_id = ?
                ORDER BY wallet_tx.created_at DESC, wallet_tx.wallet_transaction_id DESC
                LIMIT 1000
                """, this::mapTransaction, customerId);
    }

    @Transactional
    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    public WalletTransactionResponse adjust(
            SecurityUser actor, Long customerId, WalletAdjustmentRequest request) {
        requireFinance(actor);
        BigDecimal amount = normalizedAmount(request.amount());
        if (amount.signum() == 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "WALLET_ADJUSTMENT_CANNOT_BE_ZERO");
        }
        Long accountId = lockAccount(customerId);
        Integer duplicate = jdbc.queryForObject("""
                SELECT count(*) FROM ticket_wallet_transactions
                WHERE transaction_type = 'ADJUSTMENT' AND external_reference = ?
                """, Integer.class, request.reference());
        if (duplicate != null && duplicate > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "WALLET_REFERENCE_ALREADY_USED");
        }

        OffsetDateTime now = OffsetDateTime.now();
        if (amount.signum() > 0) {
            long lotId = createLot(accountId, amount, "ADMIN_ADJUSTMENT",
                    "WALLET_ADJUSTMENT", null, null, null, null, now.plusDays(CREDIT_VALID_DAYS));
            insertAdjustmentTransaction(accountId, lotId, actor.user().getId(), amount,
                    "WALLET_ADJUSTMENT", null, request.reference(), request.reason());
        } else {
            BigDecimal remaining = amount.abs();
            List<CreditLot> lots = availableLots(accountId, null, null, true);
            boolean referenceRecorded = false;
            for (CreditLot lot : lots) {
                if (remaining.signum() == 0) {
                    break;
                }
                BigDecimal consumed = remaining.min(lot.availableAmount());
                jdbc.update("""
                        UPDATE ticket_wallet_credit_lots
                        SET available_amount = available_amount - ?, adjusted_amount = adjusted_amount + ?
                        WHERE credit_lot_id = ?
                        """, consumed, consumed, lot.id());
                if (!referenceRecorded) {
                    insertAdjustmentTransaction(accountId, lot.id(), actor.user().getId(),
                            consumed.negate(), "WALLET_ADJUSTMENT_ALLOCATION", null,
                            request.reference(), request.reason());
                    referenceRecorded = true;
                } else {
                    insertTransaction(accountId, lot.id(), actor.user().getId(), "ADJUSTMENT",
                            consumed.negate(), "ADMIN_ADJUSTMENT", "WALLET_ADJUSTMENT_ALLOCATION",
                            null, null, request.reason());
                }
                remaining = remaining.subtract(consumed);
            }
            if (remaining.signum() > 0) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "INSUFFICIENT_WALLET_CREDITS");
            }
        }
        jdbc.update("UPDATE ticket_wallet_accounts SET updated_at = ? WHERE wallet_account_id = ?",
                now, accountId);
        WalletTransactionResponse referenceTransaction = jdbc.queryForObject("""
                SELECT wallet_tx.wallet_transaction_id, wallet_tx.transaction_type,
                       wallet_tx.amount, wallet_tx.source, wallet_tx.reference_type,
                       wallet_tx.reference_id, wallet_tx.external_reference, wallet_tx.reason,
                       wallet_tx.created_at
                FROM ticket_wallet_transactions wallet_tx
                WHERE wallet_tx.external_reference = ?
                  AND wallet_tx.transaction_type = 'ADJUSTMENT'
                ORDER BY wallet_tx.wallet_transaction_id DESC
                LIMIT 1
                """, this::mapTransaction, request.reference());
        return new WalletTransactionResponse(
                referenceTransaction.id(), referenceTransaction.type(), amount,
                referenceTransaction.source(), referenceTransaction.referenceType(),
                referenceTransaction.referenceId(), referenceTransaction.externalReference(),
                referenceTransaction.reason(), referenceTransaction.createdAt());
    }

    @Transactional
    public BigDecimal reserveForCheckout(
            AppUser customer, Reservation reservation, BigDecimal requestedAmount) {
        Long accountId = lockAccount(customer.getId());
        if (accountId == null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "TICKET_WALLET_NOT_FOUND");
        }
        Integer existingHold = jdbc.queryForObject("""
                SELECT count(*) FROM ticket_wallet_holds
                WHERE reservation_id = ? AND hold_status = 'RESERVED'
                """, Integer.class, reservation.getId());
        if (existingHold != null && existingHold > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "WALLET_CREDITS_ALREADY_RESERVED");
        }

        Long classId = reservation.getSeat().getRow().getSection().getTicketClass().getId();
        List<CreditLot> lots = availableLots(accountId, reservation.getMatch().getId(), classId, true);
        BigDecimal available = lots.stream().map(CreditLot::availableAmount)
                .reduce(ZERO, BigDecimal::add);
        BigDecimal requested = requestedAmount == null
                ? available.min(reservation.getFinalPrice())
                : normalizedAmount(requestedAmount);
        if (requested.signum() < 0 || requested.compareTo(reservation.getFinalPrice()) > 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_WALLET_CONTRIBUTION");
        }
        if (requested.compareTo(available) > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "INSUFFICIENT_WALLET_CREDITS");
        }
        if (requested.signum() == 0) {
            return ZERO;
        }

        BigDecimal remaining = requested;
        OffsetDateTime now = OffsetDateTime.now();
        for (CreditLot lot : lots) {
            if (remaining.signum() == 0) {
                break;
            }
            BigDecimal allocation = remaining.min(lot.availableAmount());
            jdbc.update("""
                    UPDATE ticket_wallet_credit_lots
                    SET available_amount = available_amount - ?, reserved_amount = reserved_amount + ?
                    WHERE credit_lot_id = ?
                    """, allocation, allocation, lot.id());
            jdbc.update("""
                    INSERT INTO ticket_wallet_holds
                        (reservation_id, credit_lot_id, amount, hold_status, expires_at)
                    VALUES (?, ?, ?, 'RESERVED', ?)
                    """, reservation.getId(), lot.id(), allocation, reservation.getExpiresAt());
            insertTransaction(accountId, lot.id(), null, "RESERVED", allocation,
                    lot.source(), "RESERVATION", reservation.getId(), null,
                    "Ticket wallet credits reserved for checkout");
            remaining = remaining.subtract(allocation);
        }
        jdbc.update("UPDATE ticket_wallet_accounts SET updated_at = ? WHERE wallet_account_id = ?",
                now, accountId);
        return requested;
    }

    @Transactional
    public void confirmCheckout(Payment payment, Ticket replacementTicket) {
        Long reservationId = payment.getReservation().getId();
        List<ReservedHold> holds = jdbc.query("""
                SELECT hold.wallet_hold_id, hold.credit_lot_id, hold.amount,
                       lot.wallet_account_id, lot.credit_source, lot.rollover_ticket_id,
                       lot.available_amount, lot.expires_at
                FROM ticket_wallet_holds hold
                JOIN ticket_wallet_credit_lots lot ON lot.credit_lot_id = hold.credit_lot_id
                WHERE hold.reservation_id = ? AND hold.hold_status = 'RESERVED'
                ORDER BY lot.credit_lot_id
                FOR UPDATE OF hold, lot
                """, (rs, rowNum) -> new ReservedHold(
                rs.getLong("wallet_hold_id"), rs.getLong("credit_lot_id"),
                rs.getBigDecimal("amount"), rs.getLong("wallet_account_id"),
                rs.getString("credit_source"), (Long) rs.getObject("rollover_ticket_id"),
                rs.getBigDecimal("available_amount"), rs.getObject("expires_at", OffsetDateTime.class)),
                reservationId);
        for (ReservedHold hold : holds) {
            jdbc.update("""
                    UPDATE ticket_wallet_credit_lots
                    SET reserved_amount = reserved_amount - ?, spent_amount = spent_amount + ?
                    WHERE credit_lot_id = ?
                    """, hold.amount(), hold.amount(), hold.lotId());
            jdbc.update("UPDATE ticket_wallet_holds SET hold_status = 'CONFIRMED' WHERE wallet_hold_id = ?",
                    hold.holdId());
            insertTransaction(hold.accountId(), hold.lotId(), null, "SPENT", hold.amount(),
                    hold.source(), "PAYMENT", payment.getId(), null,
                    "Ticket wallet credits applied to confirmed payment");
            if (hold.rolloverTicketId() != null) {
                completeRollover(hold, payment, replacementTicket);
            }
        }
    }

    @Transactional
    public void releaseReservation(Long reservationId) {
        List<ReservedHold> holds = jdbc.query("""
                SELECT hold.wallet_hold_id, hold.credit_lot_id, hold.amount,
                       lot.wallet_account_id, lot.credit_source, lot.rollover_ticket_id,
                       lot.available_amount, lot.expires_at
                FROM ticket_wallet_holds hold
                JOIN ticket_wallet_credit_lots lot ON lot.credit_lot_id = hold.credit_lot_id
                WHERE hold.reservation_id = ? AND hold.hold_status = 'RESERVED'
                ORDER BY lot.credit_lot_id
                FOR UPDATE OF hold, lot
                """, (rs, rowNum) -> new ReservedHold(
                rs.getLong("wallet_hold_id"), rs.getLong("credit_lot_id"),
                rs.getBigDecimal("amount"), rs.getLong("wallet_account_id"),
                rs.getString("credit_source"), (Long) rs.getObject("rollover_ticket_id"),
                rs.getBigDecimal("available_amount"), rs.getObject("expires_at", OffsetDateTime.class)),
                reservationId);
        OffsetDateTime now = OffsetDateTime.now();
        for (ReservedHold hold : holds) {
            boolean expired = !hold.expiresAt().isAfter(now);
            jdbc.update("""
                    UPDATE ticket_wallet_credit_lots
                    SET reserved_amount = reserved_amount - ?,
                        available_amount = available_amount + ?,
                        expired_amount = expired_amount + ?
                    WHERE credit_lot_id = ?
                    """, hold.amount(), expired ? ZERO : hold.amount(),
                    expired ? hold.amount() : ZERO, hold.lotId());
            jdbc.update("UPDATE ticket_wallet_holds SET hold_status = 'RELEASED' WHERE wallet_hold_id = ?",
                    hold.holdId());
            insertTransaction(hold.accountId(), hold.lotId(), null, "RELEASED", hold.amount(),
                    hold.source(), "RESERVATION", reservationId, null,
                    "Reserved ticket wallet credits released");
            if (expired) {
                insertTransaction(hold.accountId(), hold.lotId(), null, "EXPIRY", hold.amount(),
                        hold.source(), "CREDIT_LOT", hold.lotId(), null,
                        "Reserved credits expired before release");
            }
        }
    }

    @Transactional
    public void refund(PaymentRefund refund) {
        BigDecimal amount = refund.getWalletAmountToReturn();
        if (amount == null || amount.signum() == 0) {
            return;
        }
        Integer alreadyIssued = jdbc.queryForObject("""
                SELECT count(*) FROM ticket_wallet_transactions
                WHERE transaction_type = 'REFUND'
                  AND reference_type = 'PAYMENT_REFUND' AND reference_id = ?
                """, Integer.class, refund.getId());
        if (alreadyIssued != null && alreadyIssued > 0) {
            return;
        }
        Long customerId = refund.getPayment().getReservation().getCustomer().getId();
        Long accountId = lockAccount(customerId);
        OffsetDateTime now = OffsetDateTime.now();
        long lotId = createLot(accountId, amount, "REFUND", "PAYMENT_REFUND",
                refund.getId(), null, null, null, now.plusDays(CREDIT_VALID_DAYS));
        Long actorId = refund.getReviewedBy() == null ? null : refund.getReviewedBy().getId();
        insertTransaction(accountId, lotId, actorId, "REFUND", amount,
                "REFUND", "PAYMENT_REFUND", refund.getId(), null,
                "Wallet-funded ticket amount returned after refund");
        jdbc.update("UPDATE ticket_wallet_accounts SET updated_at = ? WHERE wallet_account_id = ?",
                now, accountId);
    }

    @Transactional
    public long issueRolloverCredit(Long customerId, Long ticketId, Long destinationMatchId,
                                    Long destinationTicketClassId, BigDecimal amount) {
        Long accountId = lockAccount(customerId);
        OffsetDateTime now = OffsetDateTime.now();
        long lotId = createLot(accountId, amount, "ROLLOVER", "TICKET_ROLLOVER",
                ticketId, ticketId, destinationMatchId, destinationTicketClassId,
                now.plusDays(CREDIT_VALID_DAYS));
        insertTransaction(accountId, lotId, null, "ROLLOVER", amount,
                "ROLLOVER", "TICKET", ticketId, null,
                "Unused ticket value rolled over to the next eligible match");
        return lotId;
    }

    @Transactional
    public void requeueCancelledRolloverCredit(Long creditLotId, Long rolloverId) {
        List<ExpiredCredit> lots = jdbc.query("""
                SELECT credit_lot_id, wallet_account_id, credit_source, expired_amount AS available_amount
                FROM ticket_wallet_credit_lots
                WHERE credit_lot_id = ? AND reserved_amount = 0
                FOR UPDATE
                """, (rs, rowNum) -> new ExpiredCredit(
                rs.getLong("credit_lot_id"), rs.getLong("wallet_account_id"),
                rs.getString("credit_source"), rs.getBigDecimal("available_amount")), creditLotId);
        if (lots.isEmpty()) {
            throw new IllegalStateException("Cancelled rollover credit is missing or still reserved");
        }
        ExpiredCredit lot = lots.get(0);
        jdbc.update("""
                UPDATE ticket_wallet_credit_lots
                SET available_amount = available_amount + expired_amount,
                    expired_amount = 0,
                    expires_at = CASE WHEN expires_at <= CURRENT_TIMESTAMP
                                      THEN CURRENT_TIMESTAMP + INTERVAL '90 days'
                                      ELSE expires_at END
                WHERE credit_lot_id = ?
                """, creditLotId);
        if (lot.availableAmount().signum() > 0) {
            insertTransaction(lot.accountId(), lot.id(), null, "ROLLOVER_UNLOCKED",
                    lot.availableAmount(), lot.source(), "TICKET_ROLLOVER", rolloverId, null,
                    "Expired rollover value restored after its destination match was cancelled");
        }
    }

    @Transactional
    public void retargetRolloverCredit(Long creditLotId, Long destinationMatchId,
                                       Long destinationTicketClassId) {
        int updated = jdbc.update("""
                UPDATE ticket_wallet_credit_lots
                SET eligible_match_id = ?, eligible_ticket_class_id = ?,
                    expires_at = CASE WHEN expires_at <= CURRENT_TIMESTAMP
                                      THEN CURRENT_TIMESTAMP + INTERVAL '90 days'
                                      ELSE expires_at END
                WHERE credit_lot_id = ? AND reserved_amount = 0 AND available_amount > 0
                """, destinationMatchId, destinationTicketClassId, creditLotId);
        if (updated != 1) {
            throw new IllegalStateException("Cancelled rollover credit cannot be retargeted");
        }
    }

    @Transactional
    @Scheduled(fixedDelayString = "${app.ticket-wallet.expiry-delay-ms:60000}")
    public void expireCredits() {
        List<ExpiredCredit> expired = jdbc.query("""
                SELECT lot.credit_lot_id, lot.wallet_account_id, lot.credit_source, lot.available_amount
                FROM ticket_wallet_credit_lots lot
                WHERE lot.expires_at <= CURRENT_TIMESTAMP AND lot.available_amount > 0
                  AND NOT EXISTS (
                      SELECT 1 FROM ticket_rollovers rollover
                      WHERE rollover.credit_lot_id = lot.credit_lot_id
                        AND rollover.rollover_status = 'PENDING'
                  )
                ORDER BY lot.expires_at, lot.credit_lot_id
                FOR UPDATE OF lot
                """, (rs, rowNum) -> new ExpiredCredit(
                rs.getLong("credit_lot_id"), rs.getLong("wallet_account_id"),
                rs.getString("credit_source"), rs.getBigDecimal("available_amount")));
        for (ExpiredCredit lot : expired) {
            jdbc.update("""
                    UPDATE ticket_wallet_credit_lots
                    SET expired_amount = expired_amount + available_amount, available_amount = 0
                    WHERE credit_lot_id = ?
                    """, lot.id());
            insertTransaction(lot.accountId(), lot.id(), null, "EXPIRY", lot.availableAmount(),
                    lot.source(), "CREDIT_LOT", lot.id(), null,
                    "Ticket wallet credit lot expired after 90 days");
        }
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasRole('CUSTOMER')")
    public List<RolloverResponse> rollovers(SecurityUser principal) {
        return jdbc.query("""
                SELECT rollover.rollover_id, rollover.source_ticket_id,
                       rollover.source_match_id, source_match.match_title AS source_title,
                       rollover.destination_match_id, destination_match.match_title AS destination_title,
                       rollover.rollover_status, rollover.original_value,
                       rollover.replacement_value, rollover.wallet_adjustment, rollover.created_at
                FROM ticket_rollovers rollover
                JOIN matches source_match ON source_match.match_id = rollover.source_match_id
                LEFT JOIN matches destination_match
                  ON destination_match.match_id = rollover.destination_match_id
                WHERE rollover.customer_id = ?
                ORDER BY rollover.created_at DESC, rollover.rollover_id DESC
                """, (rs, rowNum) -> new RolloverResponse(
                rs.getLong("rollover_id"), rs.getLong("source_ticket_id"),
                rs.getLong("source_match_id"), rs.getString("source_title"),
                (Long) rs.getObject("destination_match_id"), rs.getString("destination_title"),
                rs.getString("rollover_status"), rs.getBigDecimal("original_value"),
                rs.getBigDecimal("replacement_value"), rs.getBigDecimal("wallet_adjustment"),
                rs.getObject("created_at", OffsetDateTime.class)), principal.user().getId());
    }

    private void completeRollover(ReservedHold hold, Payment payment, Ticket ticket) {
        List<RolloverValue> rollovers = jdbc.query("""
                SELECT rollover_id, original_value
                FROM ticket_rollovers
                WHERE source_ticket_id = ? AND credit_lot_id = ?
                  AND destination_match_id = ? AND rollover_status = 'CREDITED'
                FOR UPDATE
                """, (rs, rowNum) -> new RolloverValue(
                rs.getLong("rollover_id"), rs.getBigDecimal("original_value")),
                hold.rolloverTicketId(), hold.lotId(), payment.getReservation().getMatch().getId());
        if (rollovers.isEmpty()) {
            return;
        }
        RolloverValue rollover = rollovers.get(0);
        BigDecimal adjustment = rollover.originalValue().subtract(ticket.getFinalPrice());
        jdbc.update("""
                UPDATE ticket_rollovers
                SET rollover_status = 'COMPLETED', replacement_ticket_id = ?,
                    replacement_value = ?, wallet_adjustment = ?, processed_at = CURRENT_TIMESTAMP
                WHERE rollover_id = ?
                """, ticket.getId(), ticket.getFinalPrice(), adjustment, rollover.id());
        if (hold.availableAmount().signum() > 0) {
            jdbc.update("""
                    UPDATE ticket_wallet_credit_lots
                    SET eligible_match_id = NULL, eligible_ticket_class_id = NULL
                    WHERE credit_lot_id = ?
                    """, hold.lotId());
            if (adjustment.signum() > 0) {
                insertTransaction(hold.accountId(), hold.lotId(), null, "ROLLOVER_DIFFERENCE",
                        adjustment.min(hold.availableAmount()), "ROLLOVER", "TICKET_ROLLOVER",
                        rollover.id(), null, "Replacement ticket cost less than the rolled-over value");
            }
            BigDecimal unlockedAfterDifference = hold.availableAmount().subtract(adjustment.max(ZERO));
            if (unlockedAfterDifference.signum() > 0) {
                insertTransaction(hold.accountId(), hold.lotId(), null, "ROLLOVER_UNLOCKED",
                        unlockedAfterDifference, "ROLLOVER", "TICKET_ROLLOVER",
                        rollover.id(), null, "Unused rollover wallet value released");
            }
        }
    }

    private Long lockAccount(Long customerId) {
        List<Long> results = jdbc.query("""
                SELECT wallet_account_id FROM ticket_wallet_accounts
                WHERE customer_id = ? FOR UPDATE
                """, (rs, rowNum) -> rs.getLong(1), customerId);
        if (results.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "TICKET_WALLET_NOT_FOUND");
        }
        return results.get(0);
    }

    private List<CreditLot> availableLots(Long accountId, Long matchId, Long classId, boolean lock) {
        String query = """
                SELECT credit_lot_id, credit_source, available_amount, expires_at
                FROM ticket_wallet_credit_lots
                WHERE wallet_account_id = ? AND available_amount > 0
                  AND expires_at > CURRENT_TIMESTAMP
                  AND (CAST(? AS BIGINT) IS NULL OR eligible_match_id IS NULL OR eligible_match_id = ?)
                  AND (CAST(? AS BIGINT) IS NULL OR eligible_ticket_class_id IS NULL OR eligible_ticket_class_id = ?)
                ORDER BY CASE WHEN credit_source = 'ROLLOVER' THEN 0 ELSE 1 END,
                         expires_at, credit_lot_id
                """ + (lock ? " FOR UPDATE" : "");
        return jdbc.query(query, (rs, rowNum) -> new CreditLot(
                rs.getLong("credit_lot_id"), rs.getString("credit_source"),
                rs.getBigDecimal("available_amount"), rs.getObject("expires_at", OffsetDateTime.class)),
                accountId, matchId, matchId, classId, classId);
    }

    private long createLot(Long accountId, BigDecimal amount, String source,
                           String referenceType, Long referenceId, Long rolloverTicketId,
                           Long eligibleMatchId, Long eligibleClassId, OffsetDateTime expiresAt) {
        BigDecimal normalized = normalizedAmount(amount);
        return jdbc.queryForObject("""
                INSERT INTO ticket_wallet_credit_lots
                    (wallet_account_id, credit_source, source_reference_type, source_reference_id,
                     rollover_ticket_id, eligible_match_id, eligible_ticket_class_id,
                     original_amount, available_amount, issued_at, expires_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)
                RETURNING credit_lot_id
                """, Long.class, accountId, source, referenceType, referenceId, rolloverTicketId,
                eligibleMatchId, eligibleClassId, normalized, normalized, expiresAt);
    }

    private void insertTransaction(Long accountId, Long lotId, Long actorId, String type,
                                   BigDecimal amount, String source, String referenceType,
                                   Long referenceId, String externalReference, String reason) {
        jdbc.update("""
                INSERT INTO ticket_wallet_transactions
                    (wallet_account_id, credit_lot_id, actor_user_id, transaction_type, amount,
                     source, reference_type, reference_id, external_reference, reason)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, accountId, lotId, actorId, type, amount, source,
                referenceType, referenceId, externalReference, reason);
    }

    private void insertAdjustmentTransaction(Long accountId, Long lotId, Long actorId,
                                             BigDecimal amount, String referenceType,
                                             Long referenceId, String externalReference, String reason) {
        List<Long> inserted = jdbc.query("""
                INSERT INTO ticket_wallet_transactions
                    (wallet_account_id, credit_lot_id, actor_user_id, transaction_type, amount,
                     source, reference_type, reference_id, external_reference, reason)
                VALUES (?, ?, ?, 'ADJUSTMENT', ?, 'ADMIN_ADJUSTMENT', ?, ?, ?, ?)
                ON CONFLICT (external_reference)
                    WHERE transaction_type = 'ADJUSTMENT' AND external_reference IS NOT NULL
                DO NOTHING
                RETURNING wallet_transaction_id
                """, (rs, rowNum) -> rs.getLong(1), accountId, lotId, actorId, amount,
                referenceType, referenceId, externalReference, reason);
        if (inserted.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "WALLET_REFERENCE_ALREADY_USED");
        }
    }

    private WalletTransactionResponse mapTransaction(ResultSet rs, int rowNum) throws SQLException {
        return new WalletTransactionResponse(
                rs.getLong("wallet_transaction_id"), rs.getString("transaction_type"),
                rs.getBigDecimal("amount"), rs.getString("source"), rs.getString("reference_type"),
                (Long) rs.getObject("reference_id"), rs.getString("external_reference"),
                rs.getString("reason"), rs.getObject("created_at", OffsetDateTime.class));
    }

    private BigDecimal normalizedAmount(BigDecimal amount) {
        if (amount == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "WALLET_AMOUNT_REQUIRED");
        }
        try {
            return amount.setScale(2, RoundingMode.UNNECESSARY);
        } catch (ArithmeticException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "WALLET_AMOUNT_MAX_TWO_DECIMALS");
        }
    }

    private void requireFinance(SecurityUser actor) {
        boolean authorized = actor.getAuthorities().stream()
                .anyMatch(authority -> List.of("ROLE_FINANCE_OFFICER", "ROLE_SUPER_ADMIN")
                        .contains(authority.getAuthority()));
        if (!authorized) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "NOT_AUTHORIZED");
        }
    }

    private record CreditLot(Long id, String source, BigDecimal availableAmount, OffsetDateTime expiresAt) {}
    private record ReservedHold(Long holdId, Long lotId, BigDecimal amount, Long accountId,
                                String source, Long rolloverTicketId, BigDecimal availableAmount,
                                OffsetDateTime expiresAt) {}
    private record ExpiredCredit(Long id, Long accountId, String source, BigDecimal availableAmount) {}
    private record RolloverValue(Long id, BigDecimal originalValue) {}
    public record RolloverResponse(Long id, Long sourceTicketId, Long sourceMatchId, String sourceMatch,
                                   Long destinationMatchId, String destinationMatch, String status,
                                   BigDecimal originalValue, BigDecimal replacementValue,
                                   BigDecimal walletAdjustment, OffsetDateTime createdAt) {}
}
