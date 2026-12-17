package com.stadium_ticketing.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.OffsetDateTime;

@Entity
@Table(name = "loyalty_accounts")
@Getter
@Setter
public class LoyaltyAccount {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "loyalty_account_id")
    private Long id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "customer_id", nullable = false, unique = true)
    private AppUser customer;

    @Column(name = "available_points", nullable = false)
    private Long availablePoints = 0L;

    @Column(name = "reserved_points", nullable = false)
    private Long reservedPoints = 0L;

    @Column(name = "lifetime_earned_points", nullable = false)
    private Long lifetimeEarnedPoints = 0L;

    @Column(name = "lifetime_redeemed_points", nullable = false)
    private Long lifetimeRedeemedPoints = 0L;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt = OffsetDateTime.now();
}
