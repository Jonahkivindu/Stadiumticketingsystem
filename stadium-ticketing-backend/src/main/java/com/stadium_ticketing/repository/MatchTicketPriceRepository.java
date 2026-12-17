package com.stadium_ticketing.repository;

import com.stadium_ticketing.entity.MatchTicketPrice;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.List;

public interface MatchTicketPriceRepository extends JpaRepository<MatchTicketPrice, Long> {
    Optional<MatchTicketPrice> findByMatchIdAndTicketClassIdAndActiveTrue(Long matchId, Long ticketClassId);
    List<MatchTicketPrice> findByMatchIdAndActiveTrue(Long matchId);
}
