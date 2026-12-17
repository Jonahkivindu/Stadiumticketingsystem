package com.stadium_ticketing.repository;

import com.stadium_ticketing.entity.TicketClass;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TicketClassRepository extends JpaRepository<TicketClass, Long> {
}
