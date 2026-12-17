package com.stadium_ticketing.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record StaffAccountStatusRequest(
        @NotBlank @Pattern(regexp = "^(ACTIVE|INACTIVE|SUSPENDED)$") String status) {
}
