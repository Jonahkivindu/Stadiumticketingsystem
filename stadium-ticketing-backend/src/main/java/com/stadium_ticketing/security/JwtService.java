package com.stadium_ticketing.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;

@Service
public class JwtService {
    private final SecretKey key;
    private final long accessMinutes;
    private final long refreshMinutes;

    public JwtService(
            @Value("${app.jwt.secret}") String secret,
            @Value("${app.jwt.access-minutes:30}") long accessMinutes,
            @Value("${app.jwt.refresh-minutes:10080}") long refreshMinutes) {
        byte[] bytes = Decoders.BASE64.decode(secret);
        this.key = Keys.hmacShaKeyFor(bytes);
        this.accessMinutes = accessMinutes;
        this.refreshMinutes = refreshMinutes;
    }

    public String generateAccessToken(SecurityUser user) {
        return generateToken(user, accessMinutes, "access");
    }

    public String generateRefreshToken(SecurityUser user) {
        return generateToken(user, refreshMinutes, "refresh");
    }

    private String generateToken(SecurityUser user, long minutes, String tokenType) {
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(user.getUsername())
                .id(UUID.randomUUID().toString())
                .claim("uid", user.user().getId())
                .claim("role", user.getAuthorities().iterator().next().getAuthority())
                .claim("token_version", user.user().getTokenVersion())
                .claim("token_type", tokenType)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(minutes * 60)))
                .signWith(key)
                .compact();
    }

    public Claims parse(String token) {
        return Jwts.parser().verifyWith(key).build()
                .parseSignedClaims(token).getPayload();
    }

    public long accessLifetimeSeconds() {
        return accessMinutes * 60;
    }
}
