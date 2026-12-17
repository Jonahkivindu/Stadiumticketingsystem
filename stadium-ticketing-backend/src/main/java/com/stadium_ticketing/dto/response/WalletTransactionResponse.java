package com.stadium_ticketing.dto.response;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

public record WalletTransactionResponse(
        Long id,
        String type,
        BigDecimal amount,
        String source,
        String referenceType,
        Long referenceId,
        String externalReference,
        String reason,
        OffsetDateTime createdAt) {
}
