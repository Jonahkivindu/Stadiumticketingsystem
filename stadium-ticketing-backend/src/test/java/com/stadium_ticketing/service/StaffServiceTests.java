package com.stadium_ticketing.service;

import com.stadium_ticketing.dto.request.StaffAccountStatusRequest;
import com.stadium_ticketing.dto.request.StaffPasswordResetRequest;
import com.stadium_ticketing.dto.request.StaffRoleUpdateRequest;
import com.stadium_ticketing.entity.AppUser;
import com.stadium_ticketing.repository.AppUserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.never;

class StaffServiceTests {
    @Test
    void updatesStaffStatusAndInvalidatesTokens() {
        AppUserRepository users = mock(AppUserRepository.class);
        PasswordEncoder encoder = mock(PasswordEncoder.class);
        StaffService service = new StaffService(users, encoder);
        AppUser staff = staff();
        when(users.findById(7L)).thenReturn(Optional.of(staff));
        when(users.save(staff)).thenReturn(staff);

        var response = service.updateStatus(7L,
                new StaffAccountStatusRequest("SUSPENDED"));

        assertEquals("SUSPENDED", response.accountStatus());
        assertEquals(2, staff.getTokenVersion());
        verify(users).save(staff);
    }

    @Test
    void resetsStaffPasswordAndInvalidatesTokens() {
        AppUserRepository users = mock(AppUserRepository.class);
        PasswordEncoder encoder = mock(PasswordEncoder.class);
        StaffService service = new StaffService(users, encoder);
        AppUser staff = staff();
        when(users.findById(7L)).thenReturn(Optional.of(staff));
        when(encoder.encode("new-password-12")).thenReturn("encoded-password");
        when(users.save(staff)).thenReturn(staff);

        service.resetPassword(7L,
                new StaffPasswordResetRequest("new-password-12"));

        assertEquals("encoded-password", staff.getPasswordHash());
        assertEquals(2, staff.getTokenVersion());
    }

    @Test
    void updatesStaffRoleAndInvalidatesTokens() {
        AppUserRepository users = mock(AppUserRepository.class);
        PasswordEncoder encoder = mock(PasswordEncoder.class);
        StaffService service = new StaffService(users, encoder);
        AppUser staff = staff();
        when(users.findById(7L)).thenReturn(Optional.of(staff));
        when(users.save(staff)).thenReturn(staff);

        var response = service.updateRole(7L,
                new StaffRoleUpdateRequest("FINANCE_OFFICER"));

        assertEquals("FINANCE_OFFICER", response.staffRole());
        assertEquals(2, staff.getTokenVersion());
    }

    @Test
    void rejectsInvalidStatusAndRoleValues() {
        AppUserRepository users = mock(AppUserRepository.class);
        StaffService service = new StaffService(users, mock(PasswordEncoder.class));

        ResponseStatusException statusError = assertThrows(ResponseStatusException.class,
                () -> service.updateStatus(7L, new StaffAccountStatusRequest("DELETED")));
        ResponseStatusException roleError = assertThrows(ResponseStatusException.class,
                () -> service.updateRole(7L, new StaffRoleUpdateRequest("CUSTOMER")));

        assertEquals(HttpStatus.BAD_REQUEST, statusError.getStatusCode());
        assertEquals(HttpStatus.BAD_REQUEST, roleError.getStatusCode());
    }

    @Test
    void rejectsInvalidDirectServiceInputsBeforeSaving() {
        AppUserRepository users = mock(AppUserRepository.class);
        PasswordEncoder encoder = mock(PasswordEncoder.class);
        StaffService service = new StaffService(users, encoder);

        ResponseStatusException roleError = assertThrows(ResponseStatusException.class,
                () -> service.createStaff(new com.stadium_ticketing.dto.request.StaffCreationRequest(
                        "Unsafe Staff", "unsafe@example.test", "+254700000099",
                        "valid-password-123", "SUPER_ADMIN")));
        assertEquals(HttpStatus.BAD_REQUEST, roleError.getStatusCode());
        verify(users, never()).save(any());

        AppUser staff = staff();
        when(users.findById(7L)).thenReturn(Optional.of(staff));
        ResponseStatusException passwordError = assertThrows(ResponseStatusException.class,
                () -> service.resetPassword(7L,
                        new StaffPasswordResetRequest("short")));
        assertEquals(HttpStatus.BAD_REQUEST, passwordError.getStatusCode());
        verify(encoder, never()).encode(anyString());
    }

    @Test
    void rejectsNonStaffUser() {
        AppUserRepository users = mock(AppUserRepository.class);
        StaffService service = new StaffService(users, mock(PasswordEncoder.class));
        AppUser customer = staff();
        customer.setAccountType("CUSTOMER");
        when(users.findById(7L)).thenReturn(Optional.of(customer));

        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> service.updateStatus(7L, new StaffAccountStatusRequest("ACTIVE")));

        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
    }

    private AppUser staff() {
        AppUser staff = new AppUser();
        staff.setId(7L);
        staff.setFullName("Test Staff");
        staff.setEmail("staff@example.test");
        staff.setPhoneNumber("+254700000007");
        staff.setPasswordHash("old-password");
        staff.setAccountType("STAFF");
        staff.setStaffRole("TICKETING_MANAGER");
        staff.setAccountStatus("ACTIVE");
        staff.setTokenVersion(1);
        return staff;
    }
}
