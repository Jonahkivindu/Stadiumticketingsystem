package com.stadium_ticketing.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.OffsetDateTime;

@Entity
@Table(name = "ticket_scans")
@Getter
@Setter
public class TicketScan {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "scan_id")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "ticket_id")
    private Ticket ticket;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "gate_attendant_id", nullable = false)
    private AppUser gateAttendant;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "match_id")
    private Match match;

    @Column(name = "scan_result", nullable = false, length = 30)
    private String scanResult;

    @Column(name = "scanned_at", nullable = false)
    private OffsetDateTime scannedAt = OffsetDateTime.now();

    @Column(name = "device_reference", length = 120)
    private String deviceReference;

    @Column
    private String notes;
}
