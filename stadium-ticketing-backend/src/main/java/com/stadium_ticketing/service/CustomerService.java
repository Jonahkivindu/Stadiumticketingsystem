package com.stadium_ticketing.service;

import com.stadium_ticketing.dto.request.ProfileUpdateRequest;
import com.stadium_ticketing.dto.response.UserResponse;
import com.stadium_ticketing.entity.AppUser;
import com.stadium_ticketing.repository.AppUserRepository;
import com.stadium_ticketing.security.SecurityUser;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CustomerService {
    private final AppUserRepository users;

    public CustomerService(AppUserRepository users) {
        this.users = users;
    }

    public UserResponse me(SecurityUser principal) {
        return UserResponse.from(principal.user());
    }

    @Transactional
    public UserResponse update(SecurityUser principal, ProfileUpdateRequest request) {
        AppUser user = users.findById(principal.user().getId()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "CUSTOMER_NOT_FOUND"));

        if (!user.getEmail().equalsIgnoreCase(request.email())
                && users.existsByEmailIgnoreCase(request.email())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "EMAIL_ALREADY_EXISTS");
        }
        if (!user.getPhoneNumber().equals(request.phoneNumber())
                && users.existsByPhoneNumber(request.phoneNumber())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "PHONE_NUMBER_ALREADY_EXISTS");
        }

        user.setFullName(request.fullName().trim());
        user.setEmail(request.email().trim().toLowerCase());
        user.setPhoneNumber(request.phoneNumber().trim());
        return UserResponse.from(users.save(user));
    }
}
