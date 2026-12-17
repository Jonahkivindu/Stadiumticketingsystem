package com.stadium_ticketing.repository;

import com.stadium_ticketing.entity.Payment;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

public interface PaymentRepository extends JpaRepository<Payment, Long> {
    Optional<Payment> findByCheckoutRequestId(String checkoutRequestId);
    List<Payment> findByReservationCustomerIdOrderByCreatedAtDesc(Long customerId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Payment p where p.id = :paymentId")
    Optional<Payment> findForUpdateById(@Param("paymentId") Long paymentId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Payment p where p.checkoutRequestId = :checkoutRequestId")
    Optional<Payment> findForCallback(@Param("checkoutRequestId") String checkoutRequestId);

    @Query("""
            select p from Payment p
            where p.status = 'PENDING' and p.checkoutRequestId is not null
              and trim(p.checkoutRequestId) <> ''
              and p.createdAt <= :olderThan
              and (p.lastReconciliationAttemptAt is null
                   or p.lastReconciliationAttemptAt <= :retryBefore)
            order by case when p.lastReconciliationAttemptAt is null then 0 else 1 end,
                     p.lastReconciliationAttemptAt asc, p.createdAt asc, p.id asc
            """)
    List<Payment> findPendingForReconciliation(@Param("olderThan") java.time.OffsetDateTime olderThan,
                                               @Param("retryBefore") java.time.OffsetDateTime retryBefore,
                                               Pageable pageable);

    @Query("""
            select p from Payment p
            where p.status = 'PENDING'
              and (p.checkoutRequestId is null or trim(p.checkoutRequestId) = '')
            order by p.createdAt asc
            """)
    List<Payment> findPendingWithoutQueryableCheckoutId(Pageable pageable);

    @Modifying
    @Transactional
    @Query("""
            update Payment p
            set p.lastReconciliationAttemptAt = :attemptedAt
            where p.id = :paymentId and p.status = 'PENDING'
              and p.createdAt <= :olderThan
              and (p.lastReconciliationAttemptAt is null
                   or p.lastReconciliationAttemptAt <= :retryBefore)
            """)
    int markReconciliationAttempt(@Param("paymentId") Long paymentId,
                                  @Param("attemptedAt") java.time.OffsetDateTime attemptedAt,
                                  @Param("olderThan") java.time.OffsetDateTime olderThan,
                                  @Param("retryBefore") java.time.OffsetDateTime retryBefore);
}
