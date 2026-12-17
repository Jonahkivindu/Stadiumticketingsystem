package com.stadium_ticketing.repository;

import com.stadium_ticketing.entity.PaymentRefund;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface PaymentRefundRepository extends JpaRepository<PaymentRefund, Long> {
    List<PaymentRefund> findByPaymentReservationCustomerIdOrderByRequestedAtDesc(Long customerId);
    List<PaymentRefund> findAllByOrderByRequestedAtDesc();
    Optional<PaymentRefund> findByPaymentId(Long paymentId);
    Optional<PaymentRefund> findByProviderConversationIdOrOriginatorConversationId(
            String providerConversationId, String originatorConversationId);
    boolean existsByProviderTransactionId(String providerTransactionId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from PaymentRefund r where r.id = :refundId")
    Optional<PaymentRefund> findForUpdate(@Param("refundId") Long refundId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select r from PaymentRefund r
            where r.providerConversationId = :conversationId
               or r.originatorConversationId = :conversationId
            """)
    List<PaymentRefund> findForCallback(@Param("conversationId") String conversationId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select r from PaymentRefund r
            where r.providerConversationId = :conversationId
              and r.originatorConversationId = :originatorId
            """)
    List<PaymentRefund> findForExactCallback(
            @Param("conversationId") String conversationId,
            @Param("originatorId") String originatorId);
}
