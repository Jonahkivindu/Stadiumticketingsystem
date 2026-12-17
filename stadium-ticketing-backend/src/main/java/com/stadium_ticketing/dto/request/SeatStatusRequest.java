package com.stadium_ticketing.dto.request;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.NotBlank;

public record SeatStatusRequest(
        @NotBlank @Pattern(regexp = "ACTIVE|UNAVAILABLE") String status) {
}
