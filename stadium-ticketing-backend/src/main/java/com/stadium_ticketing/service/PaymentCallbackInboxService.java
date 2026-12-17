package com.stadium_ticketing.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.List;

@Service
public class PaymentCallbackInboxService {
    private final JdbcTemplate jdbc;
    private final PaymentService payments;
    private final ObjectMapper objectMapper;

    public PaymentCallbackInboxService(JdbcTemplate jdbc, PaymentService payments,
                                       ObjectMapper objectMapper) {
        this.jdbc = jdbc;
        this.payments = payments;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public String accept(JsonNode callback) {
        String checkoutRequestId = payments.validateCallback(callback);
        String payload = callback.toString();
        jdbc.update("""
                INSERT INTO payment_callback_inbox
                    (payload_hash, checkout_request_id, callback_payload)
                VALUES (?, ?, ?::jsonb)
                ON CONFLICT (payload_hash) DO NOTHING
                """, hash(payload), checkoutRequestId, payload);
        return checkoutRequestId;
    }

    @Transactional
    public void processPendingForCheckout(String checkoutRequestId) {
        List<InboxEntry> callbacks = jdbc.query("""
                SELECT callback_id, callback_payload::text
                FROM payment_callback_inbox
                WHERE checkout_request_id = ? AND processed_at IS NULL
                ORDER BY received_at, callback_id
                LIMIT 100
                FOR UPDATE SKIP LOCKED
                """, (rs, rowNum) -> new InboxEntry(
                rs.getLong("callback_id"), rs.getString("callback_payload")), checkoutRequestId);
        process(callbacks);
    }

    @Scheduled(fixedDelayString = "${mpesa.callback-inbox-delay-ms:1000}")
    @Transactional
    public void retryPendingCallbacks() {
        List<InboxEntry> callbacks = jdbc.query("""
                SELECT callback_id, callback_payload::text
                FROM payment_callback_inbox
                WHERE processed_at IS NULL AND next_attempt_at <= CURRENT_TIMESTAMP
                ORDER BY next_attempt_at, received_at, callback_id
                LIMIT 100
                FOR UPDATE SKIP LOCKED
                """, (rs, rowNum) -> new InboxEntry(
                rs.getLong("callback_id"), rs.getString("callback_payload")));
        process(callbacks);
    }

    private void process(List<InboxEntry> callbacks) {
        for (InboxEntry callback : callbacks) {
            JsonNode payload = parse(callback.payload());
            if (payments.processCallbackIfAvailable(payload)) {
                jdbc.update("""
                        UPDATE payment_callback_inbox
                        SET processed_at = CURRENT_TIMESTAMP,
                            attempt_count = attempt_count + 1,
                            last_error = NULL
                        WHERE callback_id = ? AND processed_at IS NULL
                        """, callback.id());
            } else {
                jdbc.update("""
                        UPDATE payment_callback_inbox
                        SET attempt_count = attempt_count + 1,
                            next_attempt_at = CURRENT_TIMESTAMP + INTERVAL '2 seconds',
                            last_error = 'Payment checkout reference is not available yet'
                        WHERE callback_id = ? AND processed_at IS NULL
                        """, callback.id());
            }
        }
    }

    private JsonNode parse(String payload) {
        try {
            return objectMapper.readTree(payload);
        } catch (JacksonException exception) {
            throw new IllegalStateException("Persisted M-Pesa callback payload is invalid", exception);
        }
    }

    private byte[] hash(String payload) {
        try {
            return MessageDigest.getInstance("SHA-256")
                    .digest(payload.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is not available", exception);
        }
    }

    private record InboxEntry(Long id, String payload) {}
}
