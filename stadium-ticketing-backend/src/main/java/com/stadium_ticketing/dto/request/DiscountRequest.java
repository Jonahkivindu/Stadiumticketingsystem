package com.stadium_ticketing.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Set;

public record DiscountRequest(
        @NotBlank @Size(max = 150) String name,
        String description,
        @NotBlank String type,
        @NotNull @DecimalMin(value = "0.01") BigDecimal value,
        BigDecimal maximumDiscountAmount,
        Integer maximumTickets,
        @NotNull OffsetDateTime startsAt,
        @NotNull OffsetDateTime endsAt,
        boolean active,
        boolean allowStacking,
        Set<Long> matchIds,
        Set<Long> ticketClassIds) {
}
