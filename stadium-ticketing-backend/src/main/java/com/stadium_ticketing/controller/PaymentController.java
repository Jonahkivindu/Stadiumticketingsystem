package com.stadium_ticketing.controller;

import com.stadium_ticketing.dto.request.StkPushRequest;
import com.stadium_ticketing.dto.request.ReservationCheckoutRequest;
import com.stadium_ticketing.dto.response.PaymentResponse;
import com.stadium_ticketing.security.SecurityUser;
import com.stadium_ticketing.service.PaymentCallbackInboxService;
import com.stadium_ticketing.service.PaymentInitiationService;
import com.stadium_ticketing.service.PaymentService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class PaymentController {
    private final PaymentService payments;
    private final PaymentInitiationService initiation;
    private final PaymentCallbackInboxService callbackInbox;
    private final String callbackToken;

    public PaymentController(PaymentService payments, PaymentInitiationService initiation,
                             PaymentCallbackInboxService callbackInbox,
                             @Value("${mpesa.callback-token:}") String callbackToken) {
        this.payments = payments;
        this.initiation = initiation;
        this.callbackInbox = callbackInbox;
        this.callbackToken = callbackToken;
    }

    @PostMapping("/payments/mpesa/stk-push")
    @PreAuthorize("hasRole('CUSTOMER')")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public PaymentResponse stkPush(
            @AuthenticationPrincipal SecurityUser principal,
            @Valid @RequestBody StkPushRequest request) {
        return initiation.initiateStk(principal, request);
    }

    @PostMapping("/reservations/{id}/checkout")
    @PreAuthorize("hasRole('CUSTOMER')")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public PaymentResponse checkoutReservation(
            @AuthenticationPrincipal SecurityUser principal,
            @PathVariable Long id,
            @Valid @RequestBody ReservationCheckoutRequest request) {
        return initiation.initiateCheckout(principal, id, request);
    }

    @PostMapping("/payments/mpesa/callback/{token}")
    public Map<String, String> callback(@PathVariable String token, @RequestBody JsonNode callback) {
        if (callbackToken.isBlank() || !MessageDigest.isEqual(
                callbackToken.getBytes(StandardCharsets.UTF_8), token.getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "INVALID_MPESA_CALLBACK");
        }
        String checkoutRequestId = callbackInbox.accept(callback);
        callbackInbox.processPendingForCheckout(checkoutRequestId);
        return Map.of("ResultCode", "0", "ResultDesc", "Accepted");
    }

    @GetMapping("/payments/{id}")
    @PreAuthorize("hasRole('CUSTOMER')")
    public PaymentResponse get(
            @AuthenticationPrincipal SecurityUser principal,
            @PathVariable Long id) {
        return payments.get(principal, id);
    }

    @GetMapping("/payments/{id}/status")
    @PreAuthorize("hasRole('CUSTOMER')")
    public PaymentResponse status(
            @AuthenticationPrincipal SecurityUser principal,
            @PathVariable Long id) {
        return payments.get(principal, id);
    }

    @GetMapping("/customers/me/payments")
    @PreAuthorize("hasRole('CUSTOMER')")
    public List<PaymentResponse> mine(@AuthenticationPrincipal SecurityUser principal) {
        return payments.mine(principal);
    }
}
