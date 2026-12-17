package com.stadium_ticketing.dto.response;

import java.math.BigDecimal;

public record WalletSummaryResponse(
        BigDecimal availableCredits,
        BigDecimal reservedCredits,
        String currency) {
}
