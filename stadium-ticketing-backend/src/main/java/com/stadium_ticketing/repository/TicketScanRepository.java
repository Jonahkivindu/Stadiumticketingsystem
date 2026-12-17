package com.stadium_ticketing.repository;

import com.stadium_ticketing.entity.TicketScan;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TicketScanRepository extends JpaRepository<TicketScan, Long> {
    List<TicketScan> findTop100ByOrderByScannedAtDesc();
}
