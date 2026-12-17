package com.stadium_ticketing.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "ticket_classes")
@Getter
@Setter
public class TicketClass {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "ticket_class_id")
    private Long id;

    @Column(name = "class_name", nullable = false, unique = true, length = 30)
    private String name;

    @Column
    private String description;

    @Column(name = "physical_capacity", nullable = false)
    private Integer physicalCapacity;

    @Column(nullable = false)
    private boolean active = true;
}
