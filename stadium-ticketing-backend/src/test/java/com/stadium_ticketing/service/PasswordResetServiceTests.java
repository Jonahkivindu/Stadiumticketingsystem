package com.stadium_ticketing.service;

import com.stadium_ticketing.dto.request.ResetPasswordRequest;
import com.stadium_ticketing.entity.AppUser;
import com.stadium_ticketing.entity.PasswordResetToken;
import com.stadium_ticketing.repository.AppUserRepository;
import com.stadium_ticketing.repository.PasswordResetTokenRepository;
import org.junit.jupiter.api.Test;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class PasswordResetServiceTests {
    private final AppUserRepository users = mock(AppUserRepository.class);
    private final PasswordResetTokenRepository tokens = mock(PasswordResetTokenRepository.class);
    private final JavaMailSender mailSender = mock(JavaMailSender.class);
    private final PasswordEncoder passwordEncoder = mock(PasswordEncoder.class);
    private final AuditService audit = mock(AuditService.class);
    private final PasswordResetService service = new PasswordResetService(
            users, tokens, mailSender, passwordEncoder, "http://localhost:3000", "tickets@example.com",
            "smtp.example.com", audit);

    @Test
    void resetChangesPasswordConsumesTokenAndRevokesExistingJwtVersions() {
        AppUser user = new AppUser();
        user.setId(42L);
        user.setAccountStatus("ACTIVE");
        PasswordResetToken token = new PasswordResetToken();
        token.setUser(user);
        token.setExpiresAt(OffsetDateTime.now().plusMinutes(10));
        when(tokens.findForUpdate(anyString())).thenReturn(Optional.of(token));
        when(passwordEncoder.encode("new-password")).thenReturn("encoded-password");

        service.reset(new ResetPasswordRequest("one-time-token", "new-password"));

        assertEquals("encoded-password", user.getPasswordHash());
        assertEquals(1, user.getTokenVersion());
        assertNotNull(token.getUsedAt());
        verify(audit).record(eq(42L), eq("PASSWORD_RESET"), eq("USER"), eq(42L), anyString(), isNull());
    }

    @Test
    void resetRejectsExpiredToken() {
        PasswordResetToken token = new PasswordResetToken();
        token.setUser(new AppUser());
        token.setExpiresAt(OffsetDateTime.now().minusSeconds(1));
        when(tokens.findForUpdate(anyString())).thenReturn(Optional.of(token));

        assertThrows(ResponseStatusException.class,
                () -> service.reset(new ResetPasswordRequest("expired-token", "new-password")));
        verify(passwordEncoder, never()).encode(anyString());
    }
}
