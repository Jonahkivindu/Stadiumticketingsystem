package com.stadium_ticketing.dto.response;

import com.stadium_ticketing.entity.AppUser;

public record UserResponse(
        Long id,
        String fullName,
        String email,
        String phoneNumber,
        String accountType,
        String staffRole,
        String accountStatus) {
    public static UserResponse from(AppUser user) {
        return new UserResponse(
                user.getId(), user.getFullName(), user.getEmail(), user.getPhoneNumber(),
                user.getAccountType(), user.getStaffRole(), user.getAccountStatus());
    }
}
