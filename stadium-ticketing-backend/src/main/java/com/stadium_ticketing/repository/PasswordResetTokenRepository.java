package com.stadium_ticketing.repository;

import com.stadium_ticketing.entity.PasswordResetToken;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

public interface PasswordResetTokenRepository extends JpaRepository<PasswordResetToken, String> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select token from PasswordResetToken token
            where token.user.id = :userId and token.usedAt is null and token.expiresAt > :now
            """)
    List<PasswordResetToken> findActiveForUser(@Param("userId") Long userId,
                                               @Param("now") OffsetDateTime now);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select token from PasswordResetToken token where token.tokenHash = :tokenHash")
    Optional<PasswordResetToken> findForUpdate(@Param("tokenHash") String tokenHash);

    Optional<PasswordResetToken> findFirstByUser_IdOrderByCreatedAtDesc(Long userId);
}
