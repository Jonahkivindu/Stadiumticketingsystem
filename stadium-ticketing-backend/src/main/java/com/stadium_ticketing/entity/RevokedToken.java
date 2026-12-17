package com.stadium_ticketing.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.time.OffsetDateTime;

@Entity
@Table(name = "revoked_tokens")
@Getter
@Setter
public class RevokedToken {
    @Id
    @Column(name = "token_id", length = 120)
    private String tokenId;

    @Column(name = "expires_at", nullable = false)
    private OffsetDateTime expiresAt;

    @Column(name = "revoked_at", nullable = false)
    private OffsetDateTime revokedAt = OffsetDateTime.now();
}
