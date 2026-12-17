package com.stadium_ticketing.service;

import com.stadium_ticketing.dto.request.LoginRequest;
import com.stadium_ticketing.dto.request.RegisterRequest;
import com.stadium_ticketing.dto.request.RefreshRequest;
import com.stadium_ticketing.dto.request.ChangePasswordRequest;
import com.stadium_ticketing.dto.response.AuthResponse;
import com.stadium_ticketing.dto.response.UserResponse;
import com.stadium_ticketing.entity.AppUser;
import com.stadium_ticketing.entity.RevokedToken;
import com.stadium_ticketing.repository.AppUserRepository;
import com.stadium_ticketing.repository.RevokedTokenRepository;
import com.stadium_ticketing.security.JwtService;
import com.stadium_ticketing.security.SecurityUser;
import com.stadium_ticketing.security.CustomUserDetailsService;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {
    private final AppUserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final RevokedTokenRepository revokedTokens;
    private final CustomUserDetailsService userDetailsService;
    private final LoyaltyService loyaltyService;
    private final TicketWalletService wallet;
    private final AuditService auditService;
    private final LoginRateLimiter loginRateLimiter;

    public AuthService(AppUserRepository users, PasswordEncoder passwordEncoder,
                       AuthenticationManager authenticationManager, JwtService jwtService,
                       RevokedTokenRepository revokedTokens,
                       CustomUserDetailsService userDetailsService,
                       LoyaltyService loyaltyService,
                       TicketWalletService wallet,
                       AuditService auditService,
                       LoginRateLimiter loginRateLimiter) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.authenticationManager = authenticationManager;
        this.jwtService = jwtService;
        this.revokedTokens = revokedTokens;
        this.userDetailsService = userDetailsService;
        this.loyaltyService = loyaltyService;
        this.wallet = wallet;
        this.auditService = auditService;
        this.loginRateLimiter = loginRateLimiter;
    }

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        if (users.existsByEmailIgnoreCase(request.email())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "EMAIL_ALREADY_EXISTS");
        }
        if (users.existsByPhoneNumber(request.phoneNumber())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "PHONE_NUMBER_ALREADY_EXISTS");
        }

        AppUser user = new AppUser();
        user.setFullName(request.fullName().trim());
        user.setEmail(request.email().trim().toLowerCase());
        user.setPhoneNumber(request.phoneNumber().trim());
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setAccountType("CUSTOMER");
        user.setStaffRole(null);
        user.setAccountStatus("ACTIVE");
        user = users.save(user);
        loyaltyService.createAccount(user);
        wallet.createAccount(user);
        auditService.record(user.getId(), "CUSTOMER_REGISTERED", "USER", user.getId(),
                "Customer account created", null);

        SecurityUser securityUser = new SecurityUser(user);
        return response(securityUser);
    }

    public AuthResponse login(LoginRequest request, String clientAddress) {
        String rateLimitKey = clientAddress + ":" + request.email().trim().toLowerCase();
        if (loginRateLimiter.isBlocked(rateLimitKey)) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "LOGIN_RATE_LIMITED");
        }
        try {
            Authentication authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(request.email().trim().toLowerCase(),
                            request.password()));
            SecurityUser securityUser = (SecurityUser) authentication.getPrincipal();
            loginRateLimiter.clear(rateLimitKey);
            return response(securityUser);
        } catch (AuthenticationException exception) {
            loginRateLimiter.recordFailure(rateLimitKey);
            throw exception;
        }
    }

    @Transactional
    public void changePassword(SecurityUser principal, ChangePasswordRequest request) {
        AppUser user = users.findById(principal.user().getId()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND"));
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "CURRENT_PASSWORD_INCORRECT");
        }
        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "NEW_PASSWORD_MUST_BE_DIFFERENT");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.setTokenVersion(user.getTokenVersion() + 1);
        user.setUpdatedAt(java.time.OffsetDateTime.now());
        users.save(user);
        auditService.record(user.getId(), "PASSWORD_CHANGED", "USER", user.getId(),
                "Password changed by authenticated user", null);
    }

    @Transactional
    public AuthResponse refresh(RefreshRequest request) {
        try {
            var claims = jwtService.parse(request.refreshToken());
            if (!"refresh".equals(claims.get("token_type", String.class))
                    || claims.getId() == null || revokedTokens.existsById(claims.getId())) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "INVALID_REFRESH_TOKEN");
            }
            SecurityUser user = (SecurityUser) userDetailsService.loadUserByUsername(claims.getSubject());
            if (!user.isEnabled() || !user.isAccountNonLocked()) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "ACCOUNT_DISABLED");
            }
            Object tokenVersion = claims.get("token_version");
            if (!(tokenVersion instanceof Number version)
                    || version.intValue() != user.user().getTokenVersion()) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "INVALID_REFRESH_TOKEN");
            }
            RevokedToken revoked = new RevokedToken();
            revoked.setTokenId(claims.getId());
            revoked.setExpiresAt(claims.getExpiration().toInstant()
                    .atOffset(java.time.ZoneOffset.UTC));
            revokedTokens.save(revoked);
            return response(user);
        } catch (ResponseStatusException exception) {
            throw exception;
        } catch (Exception exception) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "INVALID_REFRESH_TOKEN");
        }
    }

    @Transactional
    public void logout(SecurityUser principal, String authorizationHeader, String refreshToken) {
        revoke(principal, authorizationHeader, "Bearer ");
        revoke(principal, refreshToken, null);
    }

    private void revoke(SecurityUser principal, String tokenValue, String prefix) {
        if (tokenValue == null || tokenValue.isBlank()) {
            return;
        }
        String token = prefix == null ? tokenValue
                : tokenValue.startsWith(prefix) ? tokenValue.substring(prefix.length()) : null;
        if (token == null || token.isBlank()) {
            return;
        }
        try {
            var claims = jwtService.parse(token);
            if (claims.getId() == null || claims.getExpiration() == null) {
                return;
            }
            if (!principal.getUsername().equalsIgnoreCase(claims.getSubject())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "TOKEN_OWNER_MISMATCH");
            }
            RevokedToken revoked = new RevokedToken();
            revoked.setTokenId(claims.getId());
            revoked.setExpiresAt(claims.getExpiration().toInstant()
                    .atOffset(java.time.ZoneOffset.UTC));
            revokedTokens.save(revoked);
        } catch (io.jsonwebtoken.JwtException ignored) {
            // Logout remains idempotent for expired or malformed client tokens.
        }
    }

    private AuthResponse response(SecurityUser securityUser) {
        return new AuthResponse(
                jwtService.generateAccessToken(securityUser),
                jwtService.generateRefreshToken(securityUser),
                "Bearer",
                jwtService.accessLifetimeSeconds(),
                UserResponse.from(securityUser.user()));
    }
}
