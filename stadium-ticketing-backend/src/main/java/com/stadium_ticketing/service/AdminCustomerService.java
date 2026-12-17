package com.stadium_ticketing.service;

import com.stadium_ticketing.dto.response.UserResponse;
import com.stadium_ticketing.repository.AppUserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Set;

@Service
public class AdminCustomerService {
    private static final Set<String> STATUS_VALUES = Set.of("ACTIVE", "INACTIVE", "SUSPENDED");
    private final AppUserRepository users;

    public AdminCustomerService(AppUserRepository users) {
        this.users = users;
    }

    @PreAuthorize("hasAnyRole('CUSTOMER_SUPPORT', 'SUPER_ADMIN')")
    public List<UserResponse> search(String query) {
        String normalized = query == null || query.isBlank() ? null : query.trim();
        var customers = normalized == null
                ? users.findCustomers()
                : users.searchCustomers(normalized);
        return customers.stream().map(UserResponse::from).toList();
    }

    @Transactional
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public UserResponse updateStatus(Long id, String status) {
        if (!STATUS_VALUES.contains(status)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_ACCOUNT_STATUS");
        }
        var user = users.findById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "CUSTOMER_NOT_FOUND"));
        if (!user.isCustomer()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "USER_IS_NOT_A_CUSTOMER");
        }
        if (!status.equals(user.getAccountStatus())) {
            user.setAccountStatus(status);
            user.setTokenVersion(user.getTokenVersion() + 1);
            user.setUpdatedAt(java.time.OffsetDateTime.now());
        }
        return UserResponse.from(user);
    }
}
