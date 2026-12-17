package com.stadium_ticketing.repository;

import com.stadium_ticketing.entity.CustomerMatchEntitlement;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface EntitlementRepository extends JpaRepository<CustomerMatchEntitlement, Long> {
    Optional<CustomerMatchEntitlement> findByCustomerIdAndMatchIdAndSeatId(
            Long customerId, Long matchId, Long seatId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select e from CustomerMatchEntitlement e
            where e.customer.id = :customerId and e.match.id = :matchId and e.seat.id = :seatId
            """)
    Optional<CustomerMatchEntitlement> findForUpdate(@Param("customerId") Long customerId,
                                                     @Param("matchId") Long matchId,
                                                     @Param("seatId") Long seatId);
}
