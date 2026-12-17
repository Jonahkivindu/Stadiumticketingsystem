package com.stadium_ticketing.dto.response;

import com.stadium_ticketing.entity.Payment;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public record PaymentManualReviewResponse(
        Long paymentId,
        String reference,
        String status,
        String method,
        BigDecimal amount,
        BigDecimal mpesaAmount,
        String merchantRequestId,
        String checkoutRequestId,
        String receiptNumber,
        OffsetDateTime callbackReceivedAt,
        OffsetDateTime lastReconciliationAttemptAt,
        String failureReason,
        OffsetDateTime createdAt,
        List<AuditHistoryEntry> history) {
    public static PaymentManualReviewResponse from(Payment payment, List<AuditHistoryEntry> history) {
        return new PaymentManualReviewResponse(
                payment.getId(),
                payment.getReference(),
                payment.getStatus(),
                payment.getMethod(),
                payment.getAmount(),
                payment.getMpesaAmount(),
                payment.getMerchantRequestId(),
                payment.getCheckoutRequestId(),
                payment.getMpesaReceiptNumber(),
                payment.getCallbackReceivedAt(),
                payment.getLastReconciliationAttemptAt(),
                payment.getFailureReason(),
                payment.getCreatedAt(),
                history);
    }
}
