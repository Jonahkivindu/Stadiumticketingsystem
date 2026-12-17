package com.stadium_ticketing.controller;

import com.stadium_ticketing.dto.request.PaymentManualReviewRequest;
import com.stadium_ticketing.dto.response.PaymentManualReviewResponse;
import com.stadium_ticketing.dto.response.PaymentResponse;
import com.stadium_ticketing.security.SecurityUser;
import com.stadium_ticketing.service.PaymentReconciliationService;
import com.stadium_ticketing.service.PaymentService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/payments")
@PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
public class AdminPaymentController {
    private final PaymentService payments;
    private final PaymentReconciliationService reconciliations;

    public AdminPaymentController(PaymentService payments, PaymentReconciliationService reconciliations) {
        this.payments = payments;
        this.reconciliations = reconciliations;
    }

    @PostMapping("/{paymentId}/reconcile")
    public PaymentResponse reconcile(
            @AuthenticationPrincipal SecurityUser actor, @PathVariable Long paymentId) {
        return reconciliations.reconcile(actor, paymentId);
    }

    @GetMapping("/unresolved")
    public List<PaymentManualReviewResponse> unresolvedPayments() {
        return payments.unresolvedPayments();
    }

    @PostMapping("/{paymentId}/manual-review")
    public PaymentManualReviewResponse recordUnresolvedPaymentReview(
            @AuthenticationPrincipal SecurityUser actor,
            @PathVariable Long paymentId,
            @Valid @RequestBody PaymentManualReviewRequest request) {
        return payments.recordUnresolvedPaymentReview(actor, paymentId, request.note());
    }
}
