package com.stadium_ticketing.controller;

import com.stadium_ticketing.dto.request.ProfileUpdateRequest;
import com.stadium_ticketing.dto.response.UserResponse;
import com.stadium_ticketing.security.SecurityUser;
import com.stadium_ticketing.service.CustomerService;
import com.stadium_ticketing.service.CustomerDashboardService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/customers")
@PreAuthorize("hasRole('CUSTOMER')")
public class CustomerController {
    private final CustomerService customers;
    private final CustomerDashboardService dashboard;

    public CustomerController(CustomerService customers, CustomerDashboardService dashboard) {
        this.customers = customers;
        this.dashboard = dashboard;
    }

    @GetMapping("/me")
    public UserResponse me(@AuthenticationPrincipal SecurityUser principal) {
        return customers.me(principal);
    }

    @PutMapping("/me")
    public UserResponse update(
            @AuthenticationPrincipal SecurityUser principal,
            @Valid @RequestBody ProfileUpdateRequest request) {
        return customers.update(principal, request);
    }

    @GetMapping("/me/dashboard")
    public java.util.Map<String, Object> dashboard(@AuthenticationPrincipal SecurityUser principal) {
        return dashboard.dashboard(principal.user().getId());
    }
}
