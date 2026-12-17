package com.stadium_ticketing.service;

import com.stadium_ticketing.dto.request.StkPushRequest;
import com.stadium_ticketing.dto.response.PaymentResponse;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.web.client.ResourceAccessException;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class PaymentInitiationServiceTests {
    @Test
    void callbackArrivingDuringProviderCallIsRetriedAfterResponseIdsArePersisted() {
        PaymentService payments = mock(PaymentService.class);
        MpesaDarajaService daraja = mock(MpesaDarajaService.class);
        PaymentCallbackInboxService callbacks = mock(PaymentCallbackInboxService.class);
        List<String> order = new ArrayList<>();
        PaymentService.StkPreparation preparation = preparation(31L, null);
        when(payments.prepareStkInitiation(any(), any())).thenReturn(preparation);
        when(daraja.initiate("254712345678", 500, "PAY-31")).thenAnswer(invocation -> {
            order.add("provider-request");
            callbacks.processPendingForCheckout("checkout-31");
            return Map.of("ResponseCode", "0", "CheckoutRequestID", "checkout-31");
        });
        doAnswer(invocation -> {
            order.add(order.contains("provider-response-persisted")
                    ? "callback-retried" : "early-callback-queued");
            return null;
        }).when(callbacks).processPendingForCheckout("checkout-31");
        when(payments.recordStkInitiationResponse(eq(31L), any())).thenAnswer(invocation -> {
            order.add("provider-response-persisted");
            return response(31L, "PENDING", "checkout-31");
        });
        when(payments.paymentResponse(31L)).thenReturn(response(31L, "SUCCESSFUL", "checkout-31"));

        PaymentResponse result = service(payments, daraja, callbacks).initiateStk(null, request());

        assertEquals("SUCCESSFUL", result.status());
        assertEquals(List.of("provider-request", "early-callback-queued",
                "provider-response-persisted", "callback-retried"), order);
    }

    @Test
    void providerTimeoutLeavesPaymentPendingAndDoesNotRecordAProviderResponse() {
        PaymentService payments = mock(PaymentService.class);
        MpesaDarajaService daraja = mock(MpesaDarajaService.class);
        PaymentCallbackInboxService callbacks = mock(PaymentCallbackInboxService.class);
        when(payments.prepareStkInitiation(any(), any())).thenReturn(preparation(32L, null));
        when(daraja.initiate(any(), anyInt(), any())).thenThrow(
                new ResourceAccessException("simulated network timeout"));
        when(payments.recordUnknownStkOutcome(32L,
                "Daraja request outcome is unknown; manual reconciliation is required"))
                .thenReturn(response(32L, "PENDING", null));

        PaymentResponse result = service(payments, daraja, callbacks).initiateStk(null, request());

        assertEquals("PENDING", result.status());
        verify(payments).recordUnknownStkOutcome(32L,
                "Daraja request outcome is unknown; manual reconciliation is required");
        verify(payments, never()).recordStkInitiationResponse(any(), any());
        verify(callbacks, never()).processPendingForCheckout(any());
    }

    @Test
    void preRequestConfigurationFailureIsKnownAndReleasesNoPaymentUncertainOutcome() {
        PaymentService payments = mock(PaymentService.class);
        MpesaDarajaService daraja = mock(MpesaDarajaService.class);
        PaymentCallbackInboxService callbacks = mock(PaymentCallbackInboxService.class);
        when(payments.prepareStkInitiation(any(), any())).thenReturn(preparation(35L, null));
        when(daraja.initiate(any(), anyInt(), any())).thenThrow(
                new MpesaDarajaService.DarajaConfigurationException("credentials missing"));
        when(payments.recordKnownStkConfigurationFailure(35L,
                "Daraja is not configured for payment processing"))
                .thenReturn(response(35L, "FAILED", null));

        PaymentResponse result = service(payments, daraja, callbacks).initiateStk(null, request());

        assertEquals("FAILED", result.status());
        verify(payments).recordKnownStkConfigurationFailure(35L,
                "Daraja is not configured for payment processing");
        verify(payments, never()).recordUnknownStkOutcome(any(), any());
        verify(callbacks, never()).processPendingForCheckout(any());
    }

    @Test
    void providerAcceptanceFollowedByPersistenceFailureDoesNotResubmitStk() {
        PaymentService payments = mock(PaymentService.class);
        MpesaDarajaService daraja = mock(MpesaDarajaService.class);
        PaymentCallbackInboxService callbacks = mock(PaymentCallbackInboxService.class);
        when(payments.prepareStkInitiation(any(), any()))
                .thenReturn(preparation(33L, null))
                .thenThrow(new IllegalStateException("Reservation is no longer available"));
        when(daraja.initiate(any(), anyInt(), any())).thenReturn(
                Map.of("ResponseCode", "0", "CheckoutRequestID", "checkout-33"));
        when(payments.recordStkInitiationResponse(eq(33L), any()))
                .thenThrow(new DataAccessResourceFailureException("simulated persistence failure"));
        PaymentInitiationService service = service(payments, daraja, callbacks);

        assertThrows(DataAccessResourceFailureException.class,
                () -> service.initiateStk(null, request()));
        assertThrows(IllegalStateException.class, () -> service.initiateStk(null, request()));

        verify(daraja, times(1)).initiate(any(), anyInt(), any());
        verify(callbacks, never()).processPendingForCheckout(any());
    }

    @Test
    void walletOnlyCheckoutDoesNotCallDaraja() {
        PaymentService payments = mock(PaymentService.class);
        MpesaDarajaService daraja = mock(MpesaDarajaService.class);
        PaymentCallbackInboxService callbacks = mock(PaymentCallbackInboxService.class);
        PaymentResponse completed = response(34L, "SUCCESSFUL", null);
        when(payments.prepareStkInitiation(any(), any()))
                .thenReturn(new PaymentService.StkPreparation(null, null, 0, null, completed));

        PaymentResponse result = service(payments, daraja, callbacks).initiateStk(null, request());

        assertEquals("SUCCESSFUL", result.status());
        verifyNoInteractions(daraja, callbacks);
    }

    private PaymentInitiationService service(PaymentService payments, MpesaDarajaService daraja,
                                             PaymentCallbackInboxService callbacks) {
        return new PaymentInitiationService(payments, daraja, callbacks);
    }

    private PaymentService.StkPreparation preparation(Long id, PaymentResponse immediateResponse) {
        return new PaymentService.StkPreparation(id, "254712345678", 500, "PAY-" + id, immediateResponse);
    }

    private StkPushRequest request() {
        return new StkPushRequest(1L, "254712345678", null, null);
    }

    private PaymentResponse response(Long id, String status, String checkoutRequestId) {
        return new PaymentResponse(id, "PAY-" + id, 1L, "MPESA", status,
                new BigDecimal("500.00"), BigDecimal.ZERO, 0L, BigDecimal.ZERO,
                new BigDecimal("500.00"), "KES", checkoutRequestId, null, OffsetDateTime.now());
    }
}
