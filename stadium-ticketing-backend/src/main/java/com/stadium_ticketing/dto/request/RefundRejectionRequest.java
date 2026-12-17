package com.stadium_ticketing.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RefundRejectionRequest(
        @NotBlank @Size(max = 1000) String reason) {
}
