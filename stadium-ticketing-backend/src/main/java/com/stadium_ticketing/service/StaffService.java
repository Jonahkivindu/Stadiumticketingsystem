package com.stadium_ticketing.service;

import com.stadium_ticketing.dto.request.StaffAccountRequest;
import com.stadium_ticketing.dto.request.StaffCreationRequest;
import com.stadium_ticketing.dto.request.StaffAccountStatusRequest;
import com.stadium_ticketing.dto.request.StaffPasswordResetRequest;
import com.stadium_ticketing.dto.request.StaffRoleUpdateRequest;
import com.stadium_ticketing.dto.response.UserResponse;
import com.stadium_ticketing.entity.AppUser;
import com.stadium_ticketing.repository.AppUserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Set;

@Service
public class StaffService {
    private static final Set<String> STATUS_VALUES = Set.of("ACTIVE", "INACTIVE", "SUSPENDED");
    private static final Set<String> ROLE_VALUES = Set.of(
            "STADIUM_ADMIN",
            "TICKETING_MANAGER",
            "FINANCE_OFFICER",
            "GATE_ATTENDANT",
            "CUSTOMER_SUPPORT",
            "REPORTING_OFFICER");
    private final AppUserRepository users;
    private final PasswordEncoder passwordEncoder;

    public StaffService(AppUserRepository users, PasswordEncoder passwordEncoder) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public UserResponse createGateAttendant(StaffAccountRequest request) {
        return create(request.fullName(), request.email(), request.phoneNumber(), request.password(),
                "GATE_ATTENDANT");
    }

    @Transactional
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public UserResponse createStaff(StaffCreationRequest request) {
        return create(request.fullName(), request.email(), request.phoneNumber(), request.password(),
                request.staffRole());
    }

    private UserResponse create(String fullName, String email, String phoneNumber,
                                 String password, String staffRole) {
        if (!ROLE_VALUES.contains(staffRole)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_STAFF_ROLE");
        }
        validatePassword(password);
        if (users.existsByEmailIgnoreCase(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "EMAIL_ALREADY_EXISTS");
        }
        if (users.existsByPhoneNumber(phoneNumber)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "PHONE_NUMBER_ALREADY_EXISTS");
        }
        AppUser attendant = new AppUser();
        attendant.setFullName(fullName.trim());
        attendant.setEmail(email.trim().toLowerCase());
        attendant.setPhoneNumber(phoneNumber.trim());
        attendant.setPasswordHash(passwordEncoder.encode(password));
        attendant.setAccountType("STAFF");
        attendant.setStaffRole(staffRole);
        attendant.setAccountStatus("ACTIVE");
        return UserResponse.from(users.save(attendant));
    }

    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public List<UserResponse> staffAccounts() {
        return users.findAll().stream()
                .filter(user -> "STAFF".equals(user.getAccountType()))
                .map(UserResponse::from)
                .toList();
    }

    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public List<UserResponse> gateAttendants() {
        return users.findAll().stream()
                .filter(user -> "GATE_ATTENDANT".equals(user.getStaffRole()))
                .map(UserResponse::from)
                .toList();
    }

    @Transactional
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public UserResponse updateStatus(Long id, StaffAccountStatusRequest request) {
        if (request == null || !STATUS_VALUES.contains(request.status())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_ACCOUNT_STATUS");
        }
        AppUser staff = getStaff(id);
        if (!staff.getAccountStatus().equals(request.status())) {
            staff.setAccountStatus(request.status());
            staff.setTokenVersion(staff.getTokenVersion() + 1);
            staff.setUpdatedAt(java.time.OffsetDateTime.now());
        }
        return UserResponse.from(users.save(staff));
    }

    @Transactional
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public UserResponse resetPassword(Long id, StaffPasswordResetRequest request) {
        if (request == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_PASSWORD");
        }
        validatePassword(request.newPassword());
        AppUser staff = getStaff(id);
        if (passwordEncoder.matches(request.newPassword(), staff.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "NEW_PASSWORD_MUST_BE_DIFFERENT");
        }
        staff.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        staff.setTokenVersion(staff.getTokenVersion() + 1);
        staff.setUpdatedAt(java.time.OffsetDateTime.now());
        return UserResponse.from(users.save(staff));
    }

    @Transactional
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public UserResponse updateRole(Long id, StaffRoleUpdateRequest request) {
        if (request == null || !ROLE_VALUES.contains(request.staffRole())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_STAFF_ROLE");
        }
        AppUser staff = getStaff(id);
        staff.setStaffRole(request.staffRole());
        staff.setTokenVersion(staff.getTokenVersion() + 1);
        staff.setUpdatedAt(java.time.OffsetDateTime.now());
        return UserResponse.from(users.save(staff));
    }

    private void validatePassword(String password) {
        if (password == null || password.length() < 12 || password.length() > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_PASSWORD");
        }
    }

    private AppUser getStaff(Long id) {
        AppUser user = users.findById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "STAFF_NOT_FOUND"));
        if (!"STAFF".equals(user.getAccountType())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "USER_IS_NOT_STAFF");
        }
        return user;
    }
}
