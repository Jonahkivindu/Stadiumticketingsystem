package com.stadium_ticketing.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.List;

@Service
public class PaymentRefundCallbackInboxService {
    private static final Logger log = LoggerFactory.getLogger(PaymentRefundCallbackInboxService.class);

    private final JdbcTemplate jdbc;
    private final PaymentRefundService refunds;
    private final ObjectMapper objectMapper;

    public PaymentRefundCallbackInboxService(JdbcTemplate jdbc, PaymentRefundService refunds,
                                             ObjectMapper objectMapper) {
        this.jdbc = jdbc;
        this.refunds = refunds;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public void accept(JsonNode callback, CallbackType callbackType) {
        if (callbackType == CallbackType.RESULT) {
            refunds.validateReversalCallback(callback);
        } else {
            refunds.validateReversalTimeout(callback);
        }

        String payload = callback.toString();
        byte[] payloadHash = hash(callbackType.name() + ":" + payload);
        int inserted = jdbc.update("""
                INSERT INTO payment_refund_callback_inbox
                    (payload_hash, callback_type, callback_payload)
                VALUES (?, ?, ?::jsonb)
                ON CONFLICT (payload_hash) DO NOTHING
                """, payloadHash, callbackType.name(), payload);
        if (inserted == 0) {
            return;
        }
        process(payloadHash, null, callbackType, callback);
    }

    @Scheduled(fixedDelayString = "${mpesa.refund-callback-inbox-delay-ms:1000}")
    @Transactional
    public void retryPendingCallbacks() {
        List<InboxEntry> callbacks = jdbc.query("""
                SELECT callback_id, callback_type, callback_payload::text
                FROM payment_refund_callback_inbox
                WHERE processed_at IS NULL AND next_attempt_at <= CURRENT_TIMESTAMP
                ORDER BY next_attempt_at, received_at, callback_id
                LIMIT 100
                FOR UPDATE SKIP LOCKED
                """, (rs, rowNum) -> new InboxEntry(
                rs.getLong("callback_id"),
                CallbackType.valueOf(rs.getString("callback_type")),
                rs.getString("callback_payload")));
        for (InboxEntry entry : callbacks) {
            try {
                process(null, entry.callbackId(), entry.callbackType(),
                        objectMapper.readTree(entry.payload()));
            } catch (JacksonException exception) {
                defer(entry.callbackId(), null, "Persisted reversal callback payload is invalid");
                log.warn("Persisted M-Pesa refund callback {} could not be parsed ({})",
                        entry.callbackId(), exception.getClass().getSimpleName());
            }
        }
    }

    private void process(byte[] payloadHash, Long callbackId, CallbackType callbackType,
                         JsonNode callback) {
        try {
            boolean available = callbackType == CallbackType.RESULT
                    ? refunds.processReversalCallbackIfAvailable(callback)
                    : refunds.processReversalTimeoutIfAvailable(callback);
            if (available) {
                markProcessed(callbackId, payloadHash);
            } else {
                defer(callbackId, payloadHash,
                        "Refund callback references are not committed yet");
            }
        } catch (ResponseStatusException exception) {
            defer(callbackId, payloadHash,
                    exception.getReason() == null ? "Refund callback requires manual reconciliation"
                            : exception.getReason());
            log.warn("M-Pesa refund callback requires reconciliation ({})",
                    exception.getStatusCode().value());
        } catch (DataIntegrityViolationException exception) {
            defer(callbackId, payloadHash,
                    "Provider reversal transaction ID conflicts with an existing refund");
            log.warn("M-Pesa refund callback conflicts with a persisted refund constraint ({})",
                    exception.getClass().getSimpleName());
        }
    }

    private void markProcessed(Long callbackId, byte[] payloadHash) {
        if (callbackId == null) {
            jdbc.update("""
                    UPDATE payment_refund_callback_inbox
                    SET processed_at = COALESCE(processed_at, CURRENT_TIMESTAMP),
                        attempt_count = attempt_count + 1,
                        last_error = NULL
                    WHERE payload_hash = ? AND processed_at IS NULL
                    """, payloadHash);
        } else {
            jdbc.update("""
                    UPDATE payment_refund_callback_inbox
                    SET processed_at = CURRENT_TIMESTAMP,
                        attempt_count = attempt_count + 1,
                        last_error = NULL
                    WHERE callback_id = ? AND processed_at IS NULL
                    """, callbackId);
        }
    }

    private void defer(Long callbackId, byte[] payloadHash, String reason) {
        if (callbackId == null) {
            jdbc.update("""
                    UPDATE payment_refund_callback_inbox
                    SET attempt_count = attempt_count + 1,
                        next_attempt_at = CURRENT_TIMESTAMP + INTERVAL '2 seconds',
                        last_error = ?
                    WHERE payload_hash = ? AND processed_at IS NULL
                    """, reason, payloadHash);
        } else {
            jdbc.update("""
                    UPDATE payment_refund_callback_inbox
                    SET attempt_count = attempt_count + 1,
                        next_attempt_at = CURRENT_TIMESTAMP + INTERVAL '2 seconds',
                        last_error = ?
                    WHERE callback_id = ? AND processed_at IS NULL
                    """, reason, callbackId);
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

    public enum CallbackType {
        RESULT,
        TIMEOUT
    }

    private record InboxEntry(Long callbackId, CallbackType callbackType, String payload) {}
}
