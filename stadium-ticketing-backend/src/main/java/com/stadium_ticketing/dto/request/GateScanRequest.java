package com.stadium_ticketing.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;

public record GateScanRequest(
        @NotBlank String qrToken,
        @NotNull @Positive Long matchId,
        String deviceReference) {
}
