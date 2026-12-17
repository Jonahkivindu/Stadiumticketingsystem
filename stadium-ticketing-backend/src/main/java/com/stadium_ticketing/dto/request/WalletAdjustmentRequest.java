package com.stadium_ticketing.dto.request;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record WalletAdjustmentRequest(
        @DecimalMin(value = "-10000000.00")
        @DecimalMax(value = "10000000.00")
        BigDecimal amount,
        @NotBlank @Size(max = 500) String reason,
        @NotBlank @Size(max = 120) String reference) {
}
