package com.stadium_ticketing.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record StaffRoleUpdateRequest(
        @NotBlank @Pattern(regexp = "^(STADIUM_ADMIN|TICKETING_MANAGER|FINANCE_OFFICER|GATE_ATTENDANT|CUSTOMER_SUPPORT|REPORTING_OFFICER)$")
        String staffRole) {
}
