package com.stadium_ticketing.service;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.ObjectMapper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.Mockito.*;

class PaymentCallbackInboxServiceTests {
    @Test
    void acceptsValidatedCallbackUsingAUniquePayloadHash() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        PaymentService payments = mock(PaymentService.class);
        ObjectMapper mapper = new ObjectMapper();
        var callback = mapper.readTree("""
                {"Body":{"stkCallback":{
                  "CheckoutRequestID":"checkout-inbox",
                  "ResultCode":1,
                  "ResultDesc":"Still processing"
                }}}
                """);
        when(payments.validateCallback(callback)).thenReturn("checkout-inbox");
        PaymentCallbackInboxService inbox =
                new PaymentCallbackInboxService(jdbc, payments, mapper);

        assertEquals("checkout-inbox", inbox.accept(callback));

        verify(payments).validateCallback(callback);
        verify(jdbc).update(
                contains("ON CONFLICT (payload_hash) DO NOTHING"),
                argThat((byte[] hash) -> hash != null && hash.length == 32),
                eq("checkout-inbox"),
                eq(callback.toString()));
    }
}
