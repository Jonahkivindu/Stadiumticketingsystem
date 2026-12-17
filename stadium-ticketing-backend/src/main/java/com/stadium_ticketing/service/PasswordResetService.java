package com.stadium_ticketing.service;

import com.stadium_ticketing.dto.request.ForgotPasswordRequest;
import com.stadium_ticketing.dto.request.ResetPasswordRequest;
import com.stadium_ticketing.entity.AppUser;
import com.stadium_ticketing.entity.PasswordResetToken;
import com.stadium_ticketing.repository.AppUserRepository;
import com.stadium_ticketing.repository.PasswordResetTokenRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.UriComponentsBuilder;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.HexFormat;

@Service
public class PasswordResetService {
    private final AppUserRepository users;
    private final PasswordResetTokenRepository tokens;
    private final JavaMailSender mailSender;
    private final PasswordEncoder passwordEncoder;
    private final SecureRandom secureRandom = new SecureRandom();
    private final String frontendUrl;
    private final String mailFrom;
    private final String mailHost;
    private final AuditService auditService;

    public PasswordResetService(AppUserRepository users,
                                PasswordResetTokenRepository tokens,
                                JavaMailSender mailSender,
                                PasswordEncoder passwordEncoder,
                                @Value("${app.frontend-url:http://localhost:3000}") String frontendUrl,
                                @Value("${app.mail.from:}") String mailFrom,
                                @Value("${spring.mail.host:}") String mailHost,
                                AuditService auditService) {
        this.users = users;
        this.tokens = tokens;
        this.mailSender = mailSender;
        this.passwordEncoder = passwordEncoder;
        this.frontendUrl = frontendUrl;
        this.mailFrom = mailFrom;
        this.mailHost = mailHost;
        this.auditService = auditService;
    }

    @Transactional
    public void requestReset(ForgotPasswordRequest request) {
        requireMailConfiguration();
        AppUser user = users.findByEmailIgnoreCase(request.email().trim()).orElse(null);
        if (user == null || !"ACTIVE".equals(user.getAccountStatus())) {
            return;
        }

        OffsetDateTime now = OffsetDateTime.now();
        if (tokens.findFirstByUser_IdOrderByCreatedAtDesc(user.getId())
                .filter(previous -> previous.getCreatedAt().isAfter(now.minusMinutes(1))).isPresent()) {
            return;
        }
        tokens.findActiveForUser(user.getId(), now).forEach(token -> token.setUsedAt(now));
        byte[] raw = new byte[32];
        secureRandom.nextBytes(raw);
        String resetToken = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);

        PasswordResetToken token = new PasswordResetToken();
        token.setTokenHash(hash(resetToken));
        token.setUser(user);
        token.setExpiresAt(now.plusMinutes(30));
        tokens.save(token);

        String link = UriComponentsBuilder.fromUriString(frontendUrl.replaceAll("/+$", ""))
                .path("/reset-password")
                .queryParam("token", resetToken)
                .build().encode().toUriString();
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(mailFrom);
        message.setTo(user.getEmail());
        message.setSubject("Reset your stadium ticketing password");
        message.setText("Use this one-time link within 30 minutes to reset your password:\n\n"
                + link + "\n\nIf you did not request this, you can ignore this email.");
        mailSender.send(message);
    }

    @Transactional
    public void reset(ResetPasswordRequest request) {
        if (request.token().length() > 200) {
            throw invalidToken();
        }
        OffsetDateTime now = OffsetDateTime.now();
        PasswordResetToken token = tokens.findForUpdate(hash(request.token())).orElseThrow(
                PasswordResetService::invalidToken);
        if (token.getUsedAt() != null || !token.getExpiresAt().isAfter(now)
                || !"ACTIVE".equals(token.getUser().getAccountStatus())) {
            throw invalidToken();
        }
        AppUser user = token.getUser();
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.setTokenVersion(user.getTokenVersion() + 1);
        user.setUpdatedAt(now);
        token.setUsedAt(now);
        auditService.record(user.getId(), "PASSWORD_RESET", "USER", user.getId(),
                "Password reset using one-time token", null);
    }

    private void requireMailConfiguration() {
        if (mailHost.isBlank() || mailFrom.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "PASSWORD_RESET_EMAIL_NOT_CONFIGURED");
        }
    }

    private String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }

    private static ResponseStatusException invalidToken() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "PASSWORD_RESET_TOKEN_INVALID_OR_EXPIRED");
    }
}
