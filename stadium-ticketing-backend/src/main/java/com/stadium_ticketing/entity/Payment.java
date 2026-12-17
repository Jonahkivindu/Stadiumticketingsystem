package com.stadium_ticketing.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

@Entity
@Table(name = "payments")
@Getter
@Setter
public class Payment {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "payment_id")
    private Long id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reservation_id", nullable = false, unique = true)
    private Reservation reservation;

    @Column(name = "payment_reference", nullable = false, unique = true, length = 100)
    private String reference;

    @Column(name = "payment_method", nullable = false, length = 25)
    private String method;

    @Column(name = "payment_status", nullable = false, length = 20)
    private String status = "INITIATED";

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal amount;

    @Column(name = "wallet_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal walletAmount = BigDecimal.ZERO;

    @Column(name = "points_used", nullable = false)
    private Long pointsUsed = 0L;

    @Column(name = "points_value", nullable = false, precision = 12, scale = 2)
    private BigDecimal pointsValue = BigDecimal.ZERO;

    @Column(name = "mpesa_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal mpesaAmount = BigDecimal.ZERO;

    @Column(name = "mpesa_phone_number", length = 20)
    private String mpesaPhoneNumber;

    @Column(name = "merchant_request_id", length = 120)
    private String merchantRequestId;

    @Column(name = "checkout_request_id", length = 120)
    private String checkoutRequestId;

    @Column(name = "mpesa_receipt_number", length = 100)
    private String mpesaReceiptNumber;

    @Column(name = "callback_received_at")
    private OffsetDateTime callbackReceivedAt;

    @Column(name = "completed_at")
    private OffsetDateTime completedAt;

    @Column(name = "failure_reason")
    private String failureReason;

    @Column(name = "last_reconciliation_attempt_at")
    private OffsetDateTime lastReconciliationAttemptAt;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();
}
