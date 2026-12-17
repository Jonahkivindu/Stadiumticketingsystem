package com.stadium_ticketing.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

@Entity
@Table(name = "payment_refunds")
@Getter
@Setter
public class PaymentRefund {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "refund_id")
    private Long id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "payment_id", nullable = false, unique = true)
    private Payment payment;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "ticket_id", unique = true)
    private Ticket ticket;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "requested_by", nullable = false)
    private AppUser requestedBy;

    @Column(nullable = false)
    private String reason;

    @Column(name = "refund_status", nullable = false, length = 20)
    private String status = "REQUESTED";

    @Column(name = "refund_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal amount;

    @Column(name = "points_to_return", nullable = false)
    private Long pointsToReturn = 0L;

    @Column(name = "wallet_amount_to_return", nullable = false, precision = 12, scale = 2)
    private BigDecimal walletAmountToReturn = BigDecimal.ZERO;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reviewed_by")
    private AppUser reviewedBy;

    @Column(name = "review_note")
    private String reviewNote;

    @Column(name = "requested_at", nullable = false)
    private OffsetDateTime requestedAt = OffsetDateTime.now();

    @Column(name = "reviewed_at")
    private OffsetDateTime reviewedAt;

    @Column(name = "completed_at")
    private OffsetDateTime completedAt;

    @Column(name = "provider_conversation_id", length = 120)
    private String providerConversationId;

    @Column(name = "originator_conversation_id", length = 120)
    private String originatorConversationId;

    @Column(name = "provider_transaction_id", length = 120)
    private String providerTransactionId;

    @Column(name = "failure_reason")
    private String failureReason;
}
