package com.stadium_ticketing.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.HashSet;
import java.util.Set;

@Entity
@Table(name = "discounts")
@Getter
@Setter
public class Discount {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "discount_id")
    private Long id;

    @Column(name = "discount_name", nullable = false, length = 150)
    private String name;

    @Column
    private String description;

    @Column(name = "discount_type", nullable = false, length = 30)
    private String type;

    @Column(name = "discount_value", nullable = false, precision = 12, scale = 2)
    private BigDecimal value;

    @Column(name = "maximum_discount_amount", precision = 12, scale = 2)
    private BigDecimal maximumDiscountAmount;

    @Column(name = "maximum_tickets")
    private Integer maximumTickets;

    @Column(name = "tickets_reserved", nullable = false)
    private Integer ticketsReserved = 0;

    @Column(name = "tickets_sold", nullable = false)
    private Integer ticketsSold = 0;

    @Column(name = "starts_at", nullable = false)
    private OffsetDateTime startsAt;

    @Column(name = "ends_at", nullable = false)
    private OffsetDateTime endsAt;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "allow_stacking", nullable = false)
    private boolean allowStacking;

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(name = "discount_matches",
            joinColumns = @JoinColumn(name = "discount_id"),
            inverseJoinColumns = @JoinColumn(name = "match_id"))
    private Set<Match> matches = new HashSet<>();

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(name = "discount_ticket_classes",
            joinColumns = @JoinColumn(name = "discount_id"),
            inverseJoinColumns = @JoinColumn(name = "ticket_class_id"))
    private Set<TicketClass> ticketClasses = new HashSet<>();

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();
}
