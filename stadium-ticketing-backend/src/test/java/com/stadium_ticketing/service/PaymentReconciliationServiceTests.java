package com.stadium_ticketing.service;

import com.stadium_ticketing.dto.response.PaymentResponse;
import com.stadium_ticketing.security.SecurityUser;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class PaymentReconciliationServiceTests {
    @Test
    void performsDarajaQueryOutsideDatabaseTransaction() {
        PaymentService payments = mock(PaymentService.class);
        MpesaDarajaService daraja = mock(MpesaDarajaService.class);
        SecurityUser actor = mock(SecurityUser.class);
        PaymentService.ManualReconciliationPreparation preparation =
                new PaymentService.ManualReconciliationPreparation(14L, "checkout-14");
        PaymentResponse response = mock(PaymentResponse.class);
        when(payments.prepareManualReconciliation(actor, 14L)).thenReturn(preparation);
        when(daraja.query("checkout-14")).thenAnswer(invocation -> {
            assertFalse(TransactionSynchronizationManager.isActualTransactionActive());
            return Map.of("ResultCode", "1");
        });
        when(payments.completeManualReconciliation(eq(actor), eq(preparation), any()))
                .thenReturn(response);
        PaymentReconciliationService service = new PaymentReconciliationService(payments, daraja);

        assertSame(response, service.reconcile(actor, 14L));

        verify(payments).completeManualReconciliation(actor, preparation, Map.of("ResultCode", "1"));
    }

    @Test
    void rejectsEmptyDarajaQueryResponse() {
        PaymentService payments = mock(PaymentService.class);
        MpesaDarajaService daraja = mock(MpesaDarajaService.class);
        SecurityUser actor = mock(SecurityUser.class);
        when(payments.prepareManualReconciliation(actor, 14L)).thenReturn(
                new PaymentService.ManualReconciliationPreparation(14L, "checkout-14"));
        when(daraja.query("checkout-14")).thenReturn(null);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> new PaymentReconciliationService(payments, daraja).reconcile(actor, 14L));

        assertEquals(502, exception.getStatusCode().value());
    }
}
