package com.stadium_ticketing.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "stands")
@Getter
@Setter
public class Stand {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "stand_id")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "stadium_id", nullable = false)
    private Stadium stadium;

    @Column(name = "stand_name", nullable = false, length = 80)
    private String name;

    @Column(name = "stand_code", nullable = false, length = 5)
    private String code;

    @Column(name = "display_order", nullable = false)
    private Integer displayOrder;

    @Column(name = "total_capacity", nullable = false)
    private Integer totalCapacity;

    @Column(nullable = false)
    private boolean active = true;
}
