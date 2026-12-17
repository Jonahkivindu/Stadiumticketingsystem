package com.stadium_ticketing.dto.response;

import com.stadium_ticketing.entity.LoyaltyTransaction;

import java.time.OffsetDateTime;

public record LoyaltyTransactionResponse(
        Long id,
        String type,
        Long points,
        String description,
        String referenceType,
        Long referenceId,
        OffsetDateTime createdAt) {
    public static LoyaltyTransactionResponse from(LoyaltyTransaction transaction) {
        return new LoyaltyTransactionResponse(transaction.getId(), transaction.getType(),
                transaction.getPoints(), transaction.getDescription(), transaction.getReferenceType(),
                transaction.getReferenceId(), transaction.getCreatedAt());
    }
}
