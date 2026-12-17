package com.stadium_ticketing.repository;

import com.stadium_ticketing.entity.Match;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface MatchRepository extends JpaRepository<Match, Long> {
    List<Match> findByPublicationStatusAndMatchStatusOrderByKickoffAtAsc(
            String publicationStatus, String matchStatus);

    @Lock(LockModeType.PESSIMISTIC_READ)
    @Query("select m from Match m where m.id = :id")
    Optional<Match> findForLifecycleCheckById(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select m from Match m where m.id = :id")
    Optional<Match> findForUpdateById(@Param("id") Long id);
}
