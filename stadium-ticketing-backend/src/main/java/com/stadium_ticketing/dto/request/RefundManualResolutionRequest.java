package com.stadium_ticketing.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record RefundManualResolutionRequest(
        @NotNull Resolution resolution,
        @NotBlank @Size(max = 1000) String note,
        @NotBlank @Size(max = 300) String evidenceReference,
        @Size(max = 120) String providerTransactionId) {
    public enum Resolution {
        CONFIRMED_COMPLETED,
        CONFIRMED_FAILED,
        UNRESOLVED
    }
}
