package com.stadium_ticketing.repository;

import com.stadium_ticketing.entity.Discount;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

import java.time.OffsetDateTime;

public interface DiscountRepository extends JpaRepository<Discount, Long> {
    @Query("""
            SELECT d FROM Discount d
            WHERE d.active = TRUE
              AND d.startsAt <= :now AND d.endsAt > :now
              AND (d.maximumTickets IS NULL OR d.ticketsReserved + d.ticketsSold < d.maximumTickets)
            ORDER BY d.startsAt, d.id
            """)
    List<Discount> findAvailableToCustomersAt(@Param("now") OffsetDateTime now);

    @Query(value = """
            SELECT d.* FROM discounts d
            WHERE d.active = TRUE
              AND d.starts_at <= :now AND d.ends_at > :now
              AND (d.maximum_tickets IS NULL OR d.tickets_reserved + d.tickets_sold < d.maximum_tickets)
              AND (NOT EXISTS (SELECT 1 FROM discount_matches dm WHERE dm.discount_id = d.discount_id)
                   OR EXISTS (SELECT 1 FROM discount_matches dm WHERE dm.discount_id = d.discount_id AND dm.match_id = :matchId))
              AND (NOT EXISTS (SELECT 1 FROM discount_ticket_classes dc WHERE dc.discount_id = d.discount_id)
                   OR EXISTS (SELECT 1 FROM discount_ticket_classes dc WHERE dc.discount_id = d.discount_id AND dc.ticket_class_id = :classId))
            ORDER BY d.discount_id
            LIMIT 1
            FOR UPDATE
            """, nativeQuery = true)
    Discount findFirstApplicableForUpdate(@Param("matchId") Long matchId,
                                          @Param("classId") Long classId,
                                          @Param("now") OffsetDateTime now);
}
