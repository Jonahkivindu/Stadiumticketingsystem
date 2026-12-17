package com.stadium_ticketing.dto.response;

import com.stadium_ticketing.entity.Payment;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

public record PaymentResponse(
        Long id,
        String reference,
        Long reservationId,
        String method,
        String status,
        BigDecimal amount,
        BigDecimal walletAmount,
        Long pointsUsed,
        BigDecimal pointsValue,
        BigDecimal mpesaAmount,
        String currency,
        String checkoutRequestId,
        String receiptNumber,
        OffsetDateTime createdAt) {
    public static PaymentResponse from(Payment payment) {
        return new PaymentResponse(payment.getId(), payment.getReference(),
                payment.getReservation().getId(), payment.getMethod(), payment.getStatus(),
                payment.getAmount(), payment.getWalletAmount(), payment.getPointsUsed(), payment.getPointsValue(),
                payment.getMpesaAmount(), "KES", payment.getCheckoutRequestId(),
                payment.getMpesaReceiptNumber(), payment.getCreatedAt());
    }
}
