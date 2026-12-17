package com.stadium_ticketing.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record LoyaltySettingsRequest(
        @NotNull @DecimalMin("0.0") BigDecimal pointsPerKes,
        @NotNull @DecimalMin("0.0") BigDecimal kesPerPoint,
        @NotNull Long minimumRedemptionPoints,
        BigDecimal maximumRedemptionPercentage,
        BigDecimal maximumRedemptionAmount,
        @NotNull @DecimalMin("0.0") BigDecimal eligiblePurchaseAmount,
        boolean redemptionEnabled,
        boolean earningEnabled) {
}
