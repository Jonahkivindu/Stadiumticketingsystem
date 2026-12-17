package com.stadium_ticketing.controller;

import com.stadium_ticketing.dto.request.RefundRejectionRequest;
import com.stadium_ticketing.dto.request.RefundManualResolutionRequest;
import com.stadium_ticketing.dto.request.RefundRequest;
import com.stadium_ticketing.dto.response.PaymentRefundResponse;
import com.stadium_ticketing.dto.response.RefundReviewResponse;
import com.stadium_ticketing.security.SecurityUser;
import com.stadium_ticketing.service.PaymentRefundCallbackInboxService;
import com.stadium_ticketing.service.PaymentRefundService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class PaymentRefundController {
    private final PaymentRefundService refunds;
    private final PaymentRefundCallbackInboxService callbackInbox;
    private final String callbackToken;

    public PaymentRefundController(PaymentRefundService refunds,
                                   PaymentRefundCallbackInboxService callbackInbox,
                                   @Value("${mpesa.callback-token:}") String callbackToken) {
        this.refunds = refunds;
        this.callbackInbox = callbackInbox;
        this.callbackToken = callbackToken;
    }

    @PostMapping("/payments/{paymentId}/refund-requests")
    @PreAuthorize("hasRole('CUSTOMER')")
    @ResponseStatus(HttpStatus.CREATED)
    public PaymentRefundResponse request(
            @AuthenticationPrincipal SecurityUser principal,
            @PathVariable Long paymentId,
            @Valid @RequestBody RefundRequest request) {
        return refunds.request(principal, paymentId, request.reason());
    }

    @PostMapping("/admin/customers/{customerId}/payments/{paymentId}/refund-requests")
    @PreAuthorize("hasAnyRole('CUSTOMER_SUPPORT', 'SUPER_ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    public PaymentRefundResponse requestForCustomer(
            @AuthenticationPrincipal SecurityUser actor,
            @PathVariable Long customerId,
            @PathVariable Long paymentId,
            @Valid @RequestBody RefundRequest request) {
        return refunds.requestForCustomer(actor, customerId, paymentId, request.reason());
    }

    @GetMapping("/customers/me/refunds")
    @PreAuthorize("hasRole('CUSTOMER')")
    public List<PaymentRefundResponse> mine(@AuthenticationPrincipal SecurityUser principal) {
        return refunds.mine(principal);
    }

    @GetMapping("/admin/customers/{customerId}/refunds")
    @PreAuthorize("hasAnyRole('CUSTOMER_SUPPORT', 'SUPER_ADMIN')")
    public List<PaymentRefundResponse> forCustomer(@PathVariable Long customerId) {
        return refunds.forCustomer(customerId);
    }

    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    @GetMapping("/admin/refunds")
    public List<PaymentRefundResponse> all() {
        return refunds.all();
    }

    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    @GetMapping("/admin/refunds/{refundId}/review")
    public RefundReviewResponse reviewDetails(@PathVariable Long refundId) {
        return refunds.reviewDetails(refundId);
    }

    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    @PostMapping("/admin/refunds/{refundId}/manual-resolution")
    public RefundReviewResponse recordManualResolution(
            @AuthenticationPrincipal SecurityUser principal,
            @PathVariable Long refundId,
            @Valid @RequestBody RefundManualResolutionRequest request) {
        return refunds.recordManualResolution(principal, refundId, request);
    }

    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    @PostMapping("/admin/refunds/{refundId}/approve")
    public PaymentRefundResponse approve(@AuthenticationPrincipal SecurityUser principal,
                                         @PathVariable Long refundId) {
        return refunds.approve(principal, refundId);
    }

    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    @PostMapping("/admin/refunds/{refundId}/reject")
    public PaymentRefundResponse reject(@AuthenticationPrincipal SecurityUser principal,
                                        @PathVariable Long refundId,
                                        @Valid @RequestBody RefundRejectionRequest request) {
        return refunds.reject(principal, refundId, request.reason());
    }

    @PostMapping("/payments/mpesa/reversal-callback/{token}")
    public Map<String, String> reversalCallback(@PathVariable String token,
                                                @RequestBody JsonNode callback) {
        verifyCallbackToken(token);
        callbackInbox.accept(callback, PaymentRefundCallbackInboxService.CallbackType.RESULT);
        return Map.of("ResultCode", "0", "ResultDesc", "Accepted");
    }

    @PostMapping("/payments/mpesa/reversal-timeout/{token}")
    public Map<String, String> reversalTimeout(@PathVariable String token,
                                               @RequestBody JsonNode callback) {
        verifyCallbackToken(token);
        callbackInbox.accept(callback, PaymentRefundCallbackInboxService.CallbackType.TIMEOUT);
        return Map.of("ResultCode", "0", "ResultDesc", "Accepted");
    }

    private void verifyCallbackToken(String token) {
        if (callbackToken.isBlank() || !MessageDigest.isEqual(
                callbackToken.getBytes(StandardCharsets.UTF_8), token.getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "INVALID_MPESA_CALLBACK");
        }
    }
}
