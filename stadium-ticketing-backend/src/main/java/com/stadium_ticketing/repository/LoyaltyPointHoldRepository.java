package com.stadium_ticketing.repository;

import com.stadium_ticketing.entity.LoyaltyPointHold;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface LoyaltyPointHoldRepository extends JpaRepository<LoyaltyPointHold, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select h from LoyaltyPointHold h where h.reservation.id = :reservationId")
    Optional<LoyaltyPointHold> findForReservation(@Param("reservationId") Long reservationId);
}
