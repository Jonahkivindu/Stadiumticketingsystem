package com.stadium_ticketing.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "seats")
@Getter
@Setter
public class Seat {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "seat_id")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "row_id", nullable = false)
    private SeatRow row;

    @Column(name = "seat_number", nullable = false)
    private Integer seatNumber;

    @Column(name = "seat_code", nullable = false, unique = true, length = 80)
    private String seatCode;

    @Column(name = "seat_status", nullable = false, length = 20)
    private String seatStatus = "ACTIVE";

    @Column(name = "display_order", nullable = false)
    private Integer displayOrder;
}
