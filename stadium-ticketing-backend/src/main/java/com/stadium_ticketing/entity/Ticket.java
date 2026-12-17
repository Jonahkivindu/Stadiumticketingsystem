package com.stadium_ticketing.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

@Entity
@Table(name = "tickets")
@Getter
@Setter
public class Ticket {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "ticket_id")
    private Long id;

    @Column(name = "ticket_number", nullable = false, unique = true, length = 100)
    private String ticketNumber;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reservation_id", nullable = false, unique = true)
    private Reservation reservation;

    @Column(name = "payment_id", nullable = false)
    private Long paymentId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "customer_id", nullable = false)
    private AppUser customer;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "match_id", nullable = false)
    private Match match;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "seat_id", nullable = false)
    private Seat seat;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "ticket_class_id", nullable = false)
    private TicketClass ticketClass;

    @Column(name = "original_price", nullable = false, precision = 12, scale = 2)
    private BigDecimal originalPrice;

    @Column(name = "discount_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal discountAmount = BigDecimal.ZERO;

    @Column(name = "discount_name_snapshot", length = 150)
    private String discountNameSnapshot;

    @Column(name = "discount_type_snapshot", length = 30)
    private String discountTypeSnapshot;

    @Column(name = "discount_value_snapshot", precision = 12, scale = 2)
    private BigDecimal discountValueSnapshot;

    @Column(name = "final_price", nullable = false, precision = 12, scale = 2)
    private BigDecimal finalPrice;

    @Column(name = "qr_token_hash", nullable = false, unique = true, length = 255)
    private String qrTokenHash;

    @Column(name = "qr_token_encrypted", nullable = false)
    private String qrTokenEncrypted;

    @Column(name = "ticket_status", nullable = false, length = 20)
    private String status = "VALID";

    @Column(name = "issued_at", nullable = false)
    private OffsetDateTime issuedAt = OffsetDateTime.now();

    @Column(name = "scanned_at")
    private OffsetDateTime scannedAt;

    @Column(name = "match_title_snapshot", length = 200)
    private String matchTitleSnapshot;

    @Column(name = "stand_name_snapshot", length = 80)
    private String standNameSnapshot;

    @Column(name = "section_name_snapshot", length = 120)
    private String sectionNameSnapshot;

    @Column(name = "row_label_snapshot", length = 1)
    private String rowLabelSnapshot;

    @Column(name = "seat_number_snapshot")
    private Integer seatNumberSnapshot;

    @Column(name = "seat_code_snapshot", length = 80)
    private String seatCodeSnapshot;
}
