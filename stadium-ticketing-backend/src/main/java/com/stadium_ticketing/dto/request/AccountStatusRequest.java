package com.stadium_ticketing.dto.request;

import jakarta.validation.constraints.NotBlank;

public record AccountStatusRequest(@NotBlank String status) {
}
