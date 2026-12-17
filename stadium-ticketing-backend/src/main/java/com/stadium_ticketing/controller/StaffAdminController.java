package com.stadium_ticketing.controller;

import com.stadium_ticketing.dto.request.StaffCreationRequest;
import com.stadium_ticketing.dto.request.StaffAccountStatusRequest;
import com.stadium_ticketing.dto.request.StaffPasswordResetRequest;
import com.stadium_ticketing.dto.request.StaffRoleUpdateRequest;
import com.stadium_ticketing.dto.response.UserResponse;
import com.stadium_ticketing.service.AuditService;
import com.stadium_ticketing.service.StaffService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/staff")
@PreAuthorize("hasRole('SUPER_ADMIN')")
public class StaffAdminController {
    private final StaffService staff;
    private final AuditService audit;

    public StaffAdminController(StaffService staff, AuditService audit) {
        this.staff = staff;
        this.audit = audit;
    }

    @GetMapping
    public List<UserResponse> list() {
        return staff.staffAccounts();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public UserResponse create(@Valid @RequestBody StaffCreationRequest request) {
        UserResponse user = staff.createStaff(request);
        audit.recordCurrentUser("STAFF_ACCOUNT_CREATED", "USER", user.id(),
                "Staff account created with role " + user.staffRole());
        return user;
    }

    @PatchMapping("/{id}/status")
    public UserResponse updateStatus(
            @PathVariable Long id,
            @Valid @RequestBody StaffAccountStatusRequest request) {
        UserResponse user = staff.updateStatus(id, request);
        audit.recordCurrentUser("STAFF_STATUS_UPDATED", "USER", id,
                "Staff account status changed to " + user.accountStatus());
        return user;
    }

    @PatchMapping("/{id}/password")
    public UserResponse resetPassword(
            @PathVariable Long id,
            @Valid @RequestBody StaffPasswordResetRequest request) {
        UserResponse user = staff.resetPassword(id, request);
        audit.recordCurrentUser("STAFF_PASSWORD_RESET", "USER", id,
                "Staff account password reset by super administrator");
        return user;
    }

    @PatchMapping("/{id}/role")
    public UserResponse updateRole(
            @PathVariable Long id,
            @Valid @RequestBody StaffRoleUpdateRequest request) {
        UserResponse user = staff.updateRole(id, request);
        audit.recordCurrentUser("STAFF_ROLE_UPDATED", "USER", id,
                "Staff account role changed to " + user.staffRole());
        return user;
    }
}
