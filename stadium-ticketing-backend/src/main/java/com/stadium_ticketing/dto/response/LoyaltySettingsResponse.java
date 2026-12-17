package com.stadium_ticketing.dto.response;

import com.stadium_ticketing.entity.LoyaltySettings;

import java.math.BigDecimal;

public record LoyaltySettingsResponse(
        BigDecimal pointsPerKes,
        BigDecimal kesPerPoint,
        Long minimumRedemptionPoints,
        BigDecimal maximumRedemptionPercentage,
        BigDecimal maximumRedemptionAmount,
        BigDecimal eligiblePurchaseAmount,
        boolean redemptionEnabled,
        boolean earningEnabled) {
    public static LoyaltySettingsResponse from(LoyaltySettings settings) {
        return new LoyaltySettingsResponse(settings.getPointsPerKes(), settings.getKesPerPoint(),
                settings.getMinimumRedemptionPoints(), settings.getMaximumRedemptionPercentage(),
                settings.getMaximumRedemptionAmount(), settings.getEligiblePurchaseAmount(),
                settings.isRedemptionEnabled(), settings.isEarningEnabled());
    }
}
