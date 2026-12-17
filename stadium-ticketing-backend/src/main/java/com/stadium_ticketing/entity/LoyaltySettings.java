package com.stadium_ticketing.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

@Entity
@Table(name = "loyalty_settings")
@Getter
@Setter
public class LoyaltySettings {
    @Id
    @Column(name = "settings_id")
    private Long id = 1L;

    @Column(name = "points_per_kes", nullable = false, precision = 12, scale = 4)
    private BigDecimal pointsPerKes;

    @Column(name = "kes_per_point", nullable = false, precision = 12, scale = 4)
    private BigDecimal kesPerPoint;

    @Column(name = "minimum_redemption_points", nullable = false)
    private Long minimumRedemptionPoints;

    @Column(name = "maximum_redemption_percentage", precision = 5, scale = 2)
    private BigDecimal maximumRedemptionPercentage;

    @Column(name = "maximum_redemption_amount", precision = 12, scale = 2)
    private BigDecimal maximumRedemptionAmount;

    @Column(name = "eligible_purchase_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal eligiblePurchaseAmount;

    @Column(name = "redemption_enabled", nullable = false)
    private boolean redemptionEnabled;

    @Column(name = "earning_enabled", nullable = false)
    private boolean earningEnabled;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt = OffsetDateTime.now();
}
