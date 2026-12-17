package com.stadium_ticketing.repository;

import com.stadium_ticketing.entity.MatchSeatInventory;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Modifying;

import java.util.List;
import java.util.Optional;

public interface MatchSeatInventoryRepository extends JpaRepository<MatchSeatInventory, Long> {
    List<MatchSeatInventory> findByMatchId(Long matchId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select i from MatchSeatInventory i where i.match.id = :matchId and i.seat.id = :seatId")
    Optional<MatchSeatInventory> findForUpdate(@Param("matchId") Long matchId, @Param("seatId") Long seatId);

    long countByMatchIdAndStatus(Long matchId, String status);

    @Modifying
    @Query(value = """
            INSERT INTO match_seat_inventory (match_id, seat_id, inventory_status, updated_at)
            SELECT :matchId, s.seat_id,
                   CASE WHEN s.seat_status = 'ACTIVE' THEN 'AVAILABLE' ELSE 'UNAVAILABLE' END,
                   CURRENT_TIMESTAMP
            FROM seats s
            ON CONFLICT (match_id, seat_id) DO NOTHING
            """, nativeQuery = true)
    int createInventoryForMatch(@Param("matchId") Long matchId);
}
