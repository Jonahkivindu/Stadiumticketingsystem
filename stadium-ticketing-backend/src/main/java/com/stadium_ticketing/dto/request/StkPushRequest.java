package com.stadium_ticketing.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;

import java.math.BigDecimal;

public record StkPushRequest(
        @NotNull Long reservationId,
        @NotBlank @Pattern(regexp = "^(?:\\+?254|0)?[17][0-9]{8}$") String phoneNumber,
        @PositiveOrZero Long pointsToRedeem,
        @DecimalMin("0.00") @Digits(integer = 10, fraction = 2) BigDecimal walletAmount) {
}
