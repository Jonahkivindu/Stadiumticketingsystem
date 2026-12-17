package com.stadium_ticketing.controller;

import com.stadium_ticketing.dto.request.StaffAccountRequest;
import com.stadium_ticketing.dto.response.UserResponse;
import com.stadium_ticketing.service.StaffService;
import com.stadium_ticketing.service.AuditService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/gate-attendants")
@PreAuthorize("hasRole('SUPER_ADMIN')")
public class AdminStaffController {
    private final StaffService staff;
    private final AuditService audit;

    public AdminStaffController(StaffService staff, AuditService audit) {
        this.staff = staff;
        this.audit = audit;
    }

    @GetMapping
    public List<UserResponse> list() {
        return staff.gateAttendants();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public UserResponse create(@Valid @RequestBody StaffAccountRequest request) {
        UserResponse user = staff.createGateAttendant(request);
        audit.recordCurrentUser("GATE_ATTENDANT_CREATED", "USER", user.id(),
                "Gate attendant account created");
        return user;
    }
}
