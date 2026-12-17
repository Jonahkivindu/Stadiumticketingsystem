package com.stadium_ticketing.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record PriceUpdateRequest(
        @NotNull Long ticketClassId,
        @NotNull @DecimalMin(value = "0.01") BigDecimal price) {
}
