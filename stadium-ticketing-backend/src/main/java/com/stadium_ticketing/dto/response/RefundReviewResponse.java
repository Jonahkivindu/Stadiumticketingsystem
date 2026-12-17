package com.stadium_ticketing.dto.response;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public record RefundReviewResponse(
        Long refundId,
        Long paymentId,
        Long ticketId,
        String status,
        BigDecimal amount,
        BigDecimal walletAmountToReturn,
        Long pointsToReturn,
        String reason,
        String reviewNote,
        String failureReason,
        String providerConversationId,
        String originatorConversationId,
        String providerTransactionId,
        String callbackStatus,
        OffsetDateTime requestedAt,
        OffsetDateTime reviewedAt,
        OffsetDateTime completedAt,
        List<AuditHistoryEntry> history) {
}
