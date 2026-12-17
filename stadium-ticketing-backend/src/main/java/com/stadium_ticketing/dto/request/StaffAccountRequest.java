package com.stadium_ticketing.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record StaffAccountRequest(
        @NotBlank @Size(max = 150) String fullName,
        @NotBlank @Email @Size(max = 180) String email,
        @NotBlank @Pattern(regexp = "^\\+?[0-9]{9,20}$") String phoneNumber,
        @NotBlank @Size(min = 12, max = 72) String password) {
}
