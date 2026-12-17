package com.stadium_ticketing.dto.response;

import java.math.BigDecimal;

public record LoyaltySummaryResponse(
        Long availablePoints,
        Long reservedPoints,
        Long totalEarnedPoints,
        Long totalRedeemedPoints,
        Long reversedPoints,
        BigDecimal estimatedValueKes) {
}
