package com.stadium_ticketing.dto.response;

import com.stadium_ticketing.entity.PaymentRefund;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

public record PaymentRefundResponse(
        Long id,
        Long paymentId,
        Long ticketId,
        Long customerId,
        String status,
        BigDecimal amount,
        BigDecimal walletAmountToReturn,
        Long pointsToReturn,
        String reason,
        String reviewNote,
        String failureReason,
        String providerTransactionId,
        OffsetDateTime requestedAt,
        OffsetDateTime reviewedAt,
        OffsetDateTime completedAt) {

    public static PaymentRefundResponse from(PaymentRefund refund) {
        return new PaymentRefundResponse(
                refund.getId(),
                refund.getPayment().getId(),
                refund.getTicket() == null ? null : refund.getTicket().getId(),
                refund.getPayment().getReservation().getCustomer().getId(),
                refund.getStatus(),
                refund.getAmount(),
                refund.getWalletAmountToReturn(),
                refund.getPointsToReturn(),
                refund.getReason(),
                refund.getReviewNote(),
                refund.getFailureReason(),
                refund.getProviderTransactionId(),
                refund.getRequestedAt(),
                refund.getReviewedAt(),
                refund.getCompletedAt());
    }
}
