package com.stadium_ticketing.repository;

import com.stadium_ticketing.entity.LoyaltyTransaction;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LoyaltyTransactionRepository extends JpaRepository<LoyaltyTransaction, Long> {
    List<LoyaltyTransaction> findByAccountCustomerIdOrderByCreatedAtDesc(Long customerId);
    List<LoyaltyTransaction> findByReferenceTypeAndReferenceIdAndType(
            String referenceType, Long referenceId, String type);
    List<LoyaltyTransaction> findByReferenceTypeAndReferenceId(String referenceType, Long referenceId);
    boolean existsByReferenceTypeAndReferenceIdAndType(
            String referenceType, Long referenceId, String type);
}
