package com.stadium_ticketing.service;

import com.stadium_ticketing.entity.PaymentRefund;
import com.stadium_ticketing.repository.PaymentRefundRepository;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class PaymentRefundServiceTests {
    private final PaymentRefundRepository refunds = mock(PaymentRefundRepository.class);
    private final AuditService audit = mock(AuditService.class);
    private final PaymentRefundService service = new PaymentRefundService(
            refunds, mock(com.stadium_ticketing.repository.PaymentRepository.class),
            mock(com.stadium_ticketing.repository.TicketRepository.class),
            mock(MpesaDarajaService.class), mock(LoyaltyService.class),
            mock(TicketWalletService.class), audit, mock(PlatformTransactionManager.class));

    @Test
    void callbackWithConflictingIdentifiersIsRejected() throws Exception {
        when(refunds.findForExactCallback("conversation-1", "originator-other"))
                .thenReturn(List.of());
        var callback = new ObjectMapper().readTree("""
                {"Result":{"ConversationID":"conversation-1",
                           "OriginatorConversationID":"originator-other",
                           "ResultCode":1}}
                """);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> service.processReversalCallback(callback));

        assertEquals(404, exception.getStatusCode().value());
        verify(refunds).findForExactCallback("conversation-1", "originator-other");
        verify(refunds, never()).findForCallback(anyString());
    }

    @Test
    void callbackWithAmbiguousSingleIdentifierIsRejected() throws Exception {
        when(refunds.findForCallback("shared-id"))
                .thenReturn(List.of(new PaymentRefund(), new PaymentRefund()));
        var callback = new ObjectMapper().readTree("""
                {"Result":{"ConversationID":"shared-id","ResultCode":1}}
                """);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> service.processReversalCallback(callback));

        assertEquals(409, exception.getStatusCode().value());
    }

    @Test
    void duplicateValidCallbackKeepsRefundProcessingAndAuditsOnce() throws Exception {
        PaymentRefund refund = new PaymentRefund();
        refund.setId(42L);
        refund.setStatus("PROCESSING");
        when(refunds.findForExactCallback("conversation-42", "originator-42"))
                .thenReturn(List.of(refund));
        var callback = new ObjectMapper().readTree("""
                {"Result":{"ConversationID":"conversation-42",
                           "OriginatorConversationID":"originator-42",
                           "ResultCode":1,"ResultDesc":"Reversal failed"}}
                """);

        service.processReversalCallback(callback);
        service.processReversalCallback(callback);

        assertEquals("PROCESSING", refund.getStatus());
        assertEquals("Daraja reversal callback received; independent finance verification required",
                refund.getFailureReason());
        verify(audit, times(1)).record(
                isNull(), eq("REFUND_CALLBACK_RECEIVED"), eq("PAYMENT_REFUND"), eq(42L),
                anyString(), isNull());
        verify(refunds, times(2)).findForExactCallback("conversation-42", "originator-42");
    }

    @Test
    void successfulCallbackCannotCompleteRefundOrRecordProviderTransaction() throws Exception {
        PaymentRefund refund = new PaymentRefund();
        refund.setId(43L);
        refund.setStatus("PROCESSING");
        when(refunds.findForExactCallback("conversation-43", "originator-43"))
                .thenReturn(List.of(refund));
        var callback = new ObjectMapper().readTree("""
                {"Result":{"ConversationID":"conversation-43",
                           "OriginatorConversationID":"originator-43",
                           "ResultCode":0,"TransactionID":"REV-CALLBACK-ONLY"}}
                """);

        service.processReversalCallback(callback);

        assertEquals("PROCESSING", refund.getStatus());
        assertEquals("Daraja reversal callback received; independent finance verification required",
                refund.getFailureReason());
        verify(refunds, never()).existsByProviderTransactionId(anyString());
        verify(audit, never()).record(
                isNull(), eq("REFUND_COMPLETED"), anyString(), anyLong(), anyString(), isNull());
    }
}
