package com.stadium_ticketing.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "sections")
@Getter
@Setter
public class Section {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "section_id")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "stand_id", nullable = false)
    private Stand stand;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "ticket_class_id", nullable = false)
    private TicketClass ticketClass;

    @Column(name = "section_name", nullable = false, length = 120)
    private String name;

    @Column(name = "section_number", nullable = false)
    private Integer sectionNumber;

    @Column(name = "zone_name", length = 80)
    private String zoneName;

    @Column(name = "display_order", nullable = false)
    private Integer displayOrder;

    @Column(name = "total_capacity", nullable = false)
    private Integer totalCapacity = 50;
}
