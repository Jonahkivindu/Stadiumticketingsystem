package com.stadium_ticketing.dto.response;

import com.stadium_ticketing.entity.Reservation;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

public record ReservationResponse(
        Long id,
        String reference,
        Long matchId,
        Long seatId,
        String status,
        BigDecimal originalPrice,
        String discountName,
        String discountType,
        BigDecimal discountValue,
        BigDecimal discountAmount,
        BigDecimal finalPrice,
        OffsetDateTime expiresAt) {
    public static ReservationResponse from(Reservation reservation) {
        return new ReservationResponse(
                reservation.getId(), reservation.getReference(),
                reservation.getMatch().getId(), reservation.getSeat().getId(),
                reservation.getStatus(), reservation.getOriginalPrice(),
                reservation.getDiscountNameSnapshot(), reservation.getDiscountTypeSnapshot(),
                reservation.getDiscountValueSnapshot(),
                reservation.getDiscountAmount(), reservation.getFinalPrice(),
                reservation.getExpiresAt());
    }
}
