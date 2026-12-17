package com.stadium_ticketing.service;

import com.stadium_ticketing.dto.request.ReservationCheckoutRequest;
import com.stadium_ticketing.dto.request.StkPushRequest;
import com.stadium_ticketing.dto.response.PaymentResponse;
import com.stadium_ticketing.security.SecurityUser;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClientException;

import java.util.Map;

@Service
public class PaymentInitiationService {
    private final PaymentService payments;
    private final MpesaDarajaService daraja;
    private final PaymentCallbackInboxService callbackInbox;

    public PaymentInitiationService(PaymentService payments, MpesaDarajaService daraja,
                                    PaymentCallbackInboxService callbackInbox) {
        this.payments = payments;
        this.daraja = daraja;
        this.callbackInbox = callbackInbox;
    }

    @PreAuthorize("hasRole('CUSTOMER')")
    public PaymentResponse initiateStk(SecurityUser principal, StkPushRequest request) {
        PaymentService.StkPreparation preparation = payments.prepareStkInitiation(principal, request);
        if (preparation.immediateResponse() != null) {
            return preparation.immediateResponse();
        }

        Map<String, Object> response;
        try {
            response = daraja.initiate(
                    preparation.phoneNumber(), preparation.amount(), preparation.paymentReference());
        } catch (MpesaDarajaService.DarajaConfigurationException exception) {
            return payments.recordKnownStkConfigurationFailure(preparation.paymentId(),
                    "Daraja is not configured for payment processing");
        } catch (RestClientException exception) {
            return payments.recordUnknownStkOutcome(preparation.paymentId(),
                    "Daraja request outcome is unknown; manual reconciliation is required");
        }

        PaymentResponse recorded = payments.recordStkInitiationResponse(
                preparation.paymentId(), response);
        if ("PENDING".equals(recorded.status())
                && recorded.checkoutRequestId() != null
                && !recorded.checkoutRequestId().isBlank()) {
            callbackInbox.processPendingForCheckout(recorded.checkoutRequestId());
            return payments.paymentResponse(preparation.paymentId());
        }
        return recorded;
    }

    @PreAuthorize("hasRole('CUSTOMER')")
    public PaymentResponse initiateCheckout(SecurityUser principal, Long reservationId,
                                            ReservationCheckoutRequest request) {
        return initiateStk(principal, new StkPushRequest(
                reservationId, request.phoneNumber(), request.pointsToRedeem(), request.walletAmount()));
    }
}
