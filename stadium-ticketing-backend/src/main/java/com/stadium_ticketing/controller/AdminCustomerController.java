package com.stadium_ticketing.controller;

import com.stadium_ticketing.dto.request.AccountStatusRequest;
import com.stadium_ticketing.dto.response.UserResponse;
import com.stadium_ticketing.service.AdminCustomerService;
import com.stadium_ticketing.service.AuditService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/customers")
public class AdminCustomerController {
    private final AdminCustomerService customers;
    private final AuditService audit;

    public AdminCustomerController(AdminCustomerService customers, AuditService audit) {
        this.customers = customers;
        this.audit = audit;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('CUSTOMER_SUPPORT', 'SUPER_ADMIN')")
    public List<UserResponse> search(@RequestParam(required = false) String q) {
        return customers.search(q);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public UserResponse updateStatus(
            @PathVariable Long id,
            @Valid @RequestBody AccountStatusRequest request) {
        UserResponse user = customers.updateStatus(id, request.status());
        audit.recordCurrentUser("CUSTOMER_STATUS_UPDATED", "USER", id,
                "Customer status changed to " + user.accountStatus());
        return user;
    }
}
