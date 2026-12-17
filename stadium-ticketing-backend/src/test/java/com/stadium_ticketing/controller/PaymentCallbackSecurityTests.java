package com.stadium_ticketing.controller;

import com.stadium_ticketing.service.PaymentService;
import com.stadium_ticketing.service.PaymentInitiationService;
import com.stadium_ticketing.service.PaymentCallbackInboxService;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class PaymentCallbackSecurityTests {
    @Test
    void callbackRejectsInvalidSharedToken() {
        PaymentController controller = new PaymentController(
                mock(PaymentService.class), mock(PaymentInitiationService.class),
                mock(PaymentCallbackInboxService.class), "expected-long-secret");

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> controller.callback("wrong-secret", new ObjectMapper().createObjectNode()));

        assertEquals(401, exception.getStatusCode().value());
    }

    @Test
    void callbackAcceptsConfiguredTokenAndDelegatesPayloadProcessing() {
        PaymentService payments = mock(PaymentService.class);
        PaymentCallbackInboxService inbox = mock(PaymentCallbackInboxService.class);
        PaymentController controller = new PaymentController(
                payments, mock(PaymentInitiationService.class), inbox, "expected-long-secret");
        ObjectMapper mapper = new ObjectMapper();
        var callback = mapper.createObjectNode().put("event", "stkCallback");
        org.mockito.Mockito.when(inbox.accept(callback)).thenReturn("checkout-1");

        assertEquals("0", controller.callback("expected-long-secret", callback).get("ResultCode"));
        verify(inbox).accept(callback);
        verify(inbox).processPendingForCheckout("checkout-1");
    }

    @Test
    void callbackRejectsWhenNoSharedTokenIsConfigured() {
        PaymentController controller = new PaymentController(
                mock(PaymentService.class), mock(PaymentInitiationService.class),
                mock(PaymentCallbackInboxService.class), "");

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> controller.callback("any-token", new ObjectMapper().createObjectNode()));

        assertEquals(401, exception.getStatusCode().value());
    }
}
