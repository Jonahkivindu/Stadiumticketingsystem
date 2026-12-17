package com.stadium_ticketing.service;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import tools.jackson.databind.ObjectMapper;

import java.sql.ResultSet;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class PaymentRefundCallbackInboxServiceTests {
    @Test
    void retainsEarlyCallbackAndProcessesItWhenRefundReferencesBecomeAvailable() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        PaymentRefundService refunds = mock(PaymentRefundService.class);
        ObjectMapper mapper = new ObjectMapper();
        var callback = mapper.readTree("""
                {"Result":{"ConversationID":"conversation-9",
                           "ResultCode":0,"TransactionID":"REV-9"}}
                """);
        when(refunds.processReversalCallbackIfAvailable(callback)).thenReturn(false, true);
                when(jdbc.update(
                        contains("INSERT INTO payment_refund_callback_inbox"),
                        any(byte[].class), eq("RESULT"), eq(callback.toString()))).thenReturn(1);
        doAnswer(invocation -> {
            RowMapper<?> rowMapper = invocation.getArgument(1);
            ResultSet resultSet = mock(ResultSet.class);
            when(resultSet.getLong("callback_id")).thenReturn(9L);
            when(resultSet.getString("callback_type")).thenReturn("RESULT");
            when(resultSet.getString("callback_payload")).thenReturn(callback.toString());
            return List.of(rowMapper.mapRow(resultSet, 0));
        }).when(jdbc).query(anyString(), any(RowMapper.class));
        PaymentRefundCallbackInboxService inbox =
                new PaymentRefundCallbackInboxService(jdbc, refunds, mapper);

        assertDoesNotThrow(() -> inbox.accept(
                callback, PaymentRefundCallbackInboxService.CallbackType.RESULT));
        inbox.retryPendingCallbacks();

        verify(refunds).validateReversalCallback(callback);
        verify(jdbc).update(
                contains("INSERT INTO payment_refund_callback_inbox"),
                argThat((Object hash) -> hash instanceof byte[] bytes && bytes.length == 32),
                eq("RESULT"),
                eq(callback.toString()));
        verify(jdbc).update(contains("next_attempt_at"),
                eq("Refund callback references are not committed yet"),
                argThat((Object hash) -> hash instanceof byte[] bytes && bytes.length == 32));
        verify(jdbc).update(contains("SET processed_at = CURRENT_TIMESTAMP"), eq(9L));
    }

    @Test
    void duplicateCallbackIsNotProcessedSynchronously() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        PaymentRefundService refunds = mock(PaymentRefundService.class);
        ObjectMapper mapper = new ObjectMapper();
        var callback = mapper.readTree("""
                {"Result":{"ConversationID":"conversation-duplicate",
                           "ResultCode":0,"TransactionID":"REV-DUPLICATE"}}
                """);
        when(jdbc.update(
                contains("INSERT INTO payment_refund_callback_inbox"),
                any(byte[].class), eq("RESULT"), eq(callback.toString()))).thenReturn(0);
        PaymentRefundCallbackInboxService inbox =
                new PaymentRefundCallbackInboxService(jdbc, refunds, mapper);

        inbox.accept(callback, PaymentRefundCallbackInboxService.CallbackType.RESULT);

        verify(refunds).validateReversalCallback(callback);
        verify(refunds, never()).processReversalCallbackIfAvailable(any());
    }
}
