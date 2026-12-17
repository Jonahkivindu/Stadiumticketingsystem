package com.stadium_ticketing.repository;

import com.stadium_ticketing.entity.Ticket;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface TicketRepository extends JpaRepository<Ticket, Long> {
    Optional<Ticket> findByQrTokenHash(String qrTokenHash);
    Optional<Ticket> findByPaymentId(Long paymentId);
    List<Ticket> findByCustomerIdOrderByIssuedAtDesc(Long customerId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Ticket t where t.id = :ticketId")
    Optional<Ticket> findForUpdateById(@Param("ticketId") Long ticketId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Ticket t where t.qrTokenHash = :qrTokenHash")
    Optional<Ticket> findForScan(@Param("qrTokenHash") String qrTokenHash);
}
