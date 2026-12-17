package com.stadium_ticketing.repository;

import com.stadium_ticketing.entity.RevokedToken;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.OffsetDateTime;

public interface RevokedTokenRepository extends JpaRepository<RevokedToken, String> {
    void deleteByExpiresAtBefore(OffsetDateTime time);
}
