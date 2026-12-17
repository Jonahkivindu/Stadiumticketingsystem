package com.stadium_ticketing;

import com.stadium_ticketing.repository.PaymentRepository;
import com.stadium_ticketing.service.LoyaltyService;
import com.stadium_ticketing.service.MpesaDarajaService;
import com.stadium_ticketing.service.PaymentService;
import com.stadium_ticketing.service.PaymentRefundCallbackInboxService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.ResourceAccessException;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.never;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class PaymentRefundIntegrationTests extends BackendWorkflowTestSupport {
    @Autowired
    private PlatformTransactionManager transactionManager;

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private PaymentRepository payments;

    @Autowired
    private LoyaltyService loyalty;

    @Autowired
    private PaymentRefundCallbackInboxService refundCallbackInbox;

    @Autowired
    private PaymentService paymentService;

    @MockitoBean
    private MpesaDarajaService daraja;

    @Value("${mpesa.callback-token}")
    private String callbackToken;

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void cancelledMatchKeepsCustomerRequestAndFinanceApprovedRefundWorkflow() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String financeToken = createStaffToken("FINANCE_OFFICER");
        String customerToken = registerCustomerToken();
        PaidTicket paid = createPaidTicketInTransaction(adminToken, customerToken);
        Long matchId = jdbcTemplate.queryForObject("""
                SELECT match_id FROM reservations WHERE reservation_id = ?
                """, Long.class, paid.reservationId());

        mvc.perform(post("/api/v1/admin/matches/{id}/cancel", matchId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.matchStatus").value("CANCELLED"));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT count(*) FROM payment_refunds WHERE payment_id = ?",
                Integer.class, paid.paymentId()));
        verify(daraja, never()).reverse(anyString(), anyInt(), anyString());

        MvcResult refundRequest = mvc.perform(post(
                                "/api/v1/payments/{paymentId}/refund-requests", paid.paymentId())
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("reason", "Match was cancelled"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("REQUESTED"))
                .andReturn();
        long refundId = readJson(refundRequest).path("id").asLong();

        when(daraja.reverse(anyString(), anyInt(), anyString())).thenReturn(Map.of(
                "ResponseCode", "0",
                "ConversationID", "cancelled-match-conversation-" + UUID.randomUUID(),
                "OriginatorConversationID", "cancelled-match-originator-" + UUID.randomUUID()));
        mvc.perform(post("/api/v1/admin/refunds/{id}/approve", refundId)
                        .header("Authorization", bearer(financeToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PROCESSING"));
        verify(daraja).reverse(anyString(), anyInt(), anyString());
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void earlyReversalCallbackIsReplayedWithoutCompletingRefund() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String financeToken = createStaffToken("FINANCE_OFFICER");
        String customerToken = registerCustomerToken();
        PaidTicket paid = createPaidTicketInTransaction(adminToken, customerToken);
        MvcResult request = mvc.perform(post("/api/v1/payments/{id}/refund-requests", paid.paymentId())
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("reason", "Early callback test"))))
                .andExpect(status().isCreated())
                .andReturn();
        long refundId = readJson(request).path("id").asLong();
        String conversationId = "early-callback-" + UUID.randomUUID();
        String originatorId = "early-originator-" + UUID.randomUUID();
        String transactionId = "REV-EARLY-" + UUID.randomUUID();
        Map<String, Object> callback = Map.of("Result", Map.of(
                "ConversationID", conversationId,
                "OriginatorConversationID", originatorId,
                "ResultCode", 0,
                "TransactionID", transactionId));

        when(daraja.reverse(anyString(), anyInt(), anyString())).thenAnswer(invocation -> {
            mvc.perform(post("/api/v1/payments/mpesa/reversal-callback/{token}", callbackToken)
                            .contentType(APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(callback)))
                    .andExpect(status().isOk());
            return Map.of("ResponseCode", "0",
                    "ConversationID", conversationId,
                    "OriginatorConversationID", originatorId);
        });
        mvc.perform(post("/api/v1/admin/refunds/{id}/approve", refundId)
                        .header("Authorization", bearer(financeToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PROCESSING"));

        assertEquals(1, jdbcTemplate.update("""
                UPDATE payment_refund_callback_inbox
                SET next_attempt_at = CURRENT_TIMESTAMP
                WHERE callback_payload #>> '{Result,ConversationID}' = ?
                  AND processed_at IS NULL
                """, conversationId));
        refundCallbackInbox.retryPendingCallbacks();

        assertEquals("PROCESSING", jdbcTemplate.queryForObject(
                "SELECT refund_status FROM payment_refunds WHERE refund_id = ?",
                String.class, refundId));
        assertNull(jdbcTemplate.queryForObject(
                "SELECT provider_transaction_id FROM payment_refunds WHERE refund_id = ?",
                String.class, refundId));
        assertEquals(1, jdbcTemplate.queryForObject("""
                SELECT count(*) FROM payment_refund_callback_inbox
                WHERE callback_payload #>> '{Result,ConversationID}' = ?
                  AND processed_at IS NOT NULL
                """, Integer.class, conversationId));
    }

    @Test
    void providerReversalTransactionIdCannotBeSharedBetweenRefunds() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String customerToken = registerCustomerToken();
        PaidTicket first = createPaidTicket(adminToken, customerToken);
        PaidTicket second = createPaidTicket(adminToken, customerToken);
        MvcResult firstRequest = mvc.perform(post(
                                "/api/v1/payments/{id}/refund-requests", first.paymentId())
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("reason", "Unique reference test"))))
                .andExpect(status().isCreated())
                .andReturn();
        MvcResult secondRequest = mvc.perform(post(
                                "/api/v1/payments/{id}/refund-requests", second.paymentId())
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("reason", "Unique reference test"))))
                .andExpect(status().isCreated())
                .andReturn();
        long firstRefundId = readJson(firstRequest).path("id").asLong();
        long secondRefundId = readJson(secondRequest).path("id").asLong();
        jdbcTemplate.update("""
                UPDATE payment_refunds SET provider_transaction_id = ? WHERE refund_id = ?
                """, "REV-UNIQUE-TEST", firstRefundId);

        assertThrows(DataIntegrityViolationException.class, () -> jdbcTemplate.update("""
                UPDATE payment_refunds SET provider_transaction_id = ? WHERE refund_id = ?
                """, "REV-UNIQUE-TEST", secondRefundId));
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void reversalCallbackRequiresFinanceVerificationBeforeCompletingRefund() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String customerToken = registerCustomerToken();
        PaidTicket paid = createPaidTicket(adminToken, customerToken);
        jdbcTemplate.update("""
                UPDATE loyalty_accounts
                SET available_points = 150, lifetime_redeemed_points = 1050
                WHERE customer_id = (SELECT customer_id FROM reservations WHERE reservation_id = ?)
                """, paid.reservationId());
        Long accountId = jdbcTemplate.queryForObject("""
                SELECT loyalty_account_id FROM loyalty_accounts
                WHERE customer_id = (SELECT customer_id FROM reservations WHERE reservation_id = ?)
                """, Long.class, paid.reservationId());
        jdbcTemplate.update("""
                INSERT INTO loyalty_transactions
                    (loyalty_account_id, transaction_type, points, description, reference_type, reference_id)
                VALUES (?, 'REDEEMED', 1050, 'Points spent before refund', 'PAYMENT', ?)
                """, accountId, paid.paymentId());
        entityManager.clear();

        MvcResult request = mvc.perform(post("/api/v1/payments/{id}/refund-requests", paid.paymentId())
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("reason", "Unable to attend the match"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("REQUESTED"))
                .andExpect(jsonPath("$.amount").value(1200.0))
                .andReturn();
        long refundId = readJson(request).path("id").asLong();
        flushIfTransactionActive();
        assertEquals("REFUND_PENDING", jdbcTemplate.queryForObject(
                "SELECT ticket_status FROM tickets WHERE ticket_id = ?", String.class, paid.ticketId()));
        mvc.perform(get("/api/v1/admin/refunds")
                        .header("Authorization", bearer(customerToken)))
                .andExpect(status().isForbidden());

        String conversationId = "reversal-" + UUID.randomUUID();
        String originatorId = "originator-" + UUID.randomUUID();
        jdbcTemplate.update("""
                UPDATE payment_refunds
                SET refund_status = 'PROCESSING',
                    provider_conversation_id = ?, originator_conversation_id = ?
                WHERE refund_id = ?
                """, conversationId, originatorId, refundId);
        entityManager.clear();

        Map<String, Object> timeout = Map.of("Result", Map.of(
                "ConversationID", conversationId,
                "OriginatorConversationID", originatorId));
        mvc.perform(post("/api/v1/payments/mpesa/reversal-timeout/{token}", callbackToken)
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(timeout)))
                .andExpect(status().isOk());
        mvc.perform(post("/api/v1/payments/mpesa/reversal-timeout/{token}", callbackToken)
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(timeout)))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/admin/refunds/{id}/review", refundId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.providerConversationId").value(conversationId))
                .andExpect(jsonPath("$.originatorConversationId").value(originatorId))
                .andExpect(jsonPath("$.callbackStatus").value("TIMED_OUT"));

        Map<String, Object> callback = Map.of("Result", Map.of(
                "ConversationID", conversationId,
                "OriginatorConversationID", originatorId,
                "ResultCode", 0,
                "ResultDesc", "Reversal completed",
                "TransactionID", "REV" + UUID.randomUUID()));
        mvc.perform(post("/api/v1/payments/mpesa/reversal-callback/{token}", "invalid")
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(callback)))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/payments/mpesa/reversal-callback/{token}", callbackToken)
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("Result", Map.of(
                                "ConversationID", conversationId)))))
                .andExpect(status().isBadRequest());
        String unknownConversationId = "unknown-reversal-" + UUID.randomUUID();
        String unknownTransactionId = "REV-UNKNOWN-" + UUID.randomUUID();
        mvc.perform(post("/api/v1/payments/mpesa/reversal-callback/{token}", callbackToken)
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("Result", Map.of(
                                "ConversationID", unknownConversationId,
                                "ResultCode", 0,
                                "TransactionID", unknownTransactionId)))))
                .andExpect(status().isOk());
        assertEquals(1, jdbcTemplate.queryForObject("""
                SELECT count(*) FROM payment_refund_callback_inbox
                WHERE processed_at IS NULL
                  AND callback_payload #>> '{Result,ConversationID}' = ?
                """, Integer.class, unknownConversationId));
        mvc.perform(post("/api/v1/payments/mpesa/reversal-callback/{token}", callbackToken)
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("Result", Map.of(
                                "ConversationID", conversationId,
                                "OriginatorConversationID", "conflicting-originator",
                                "ResultCode", 0,
                                "TransactionID", "REV-CONFLICT")))))
                .andExpect(status().isOk());
        mvc.perform(post("/api/v1/payments/mpesa/reversal-callback/{token}", callbackToken)
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(callback)))
                .andExpect(status().isOk());
        flushIfTransactionActive();
        mvc.perform(post("/api/v1/payments/mpesa/reversal-callback/{token}", callbackToken)
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(callback)))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/admin/refunds/{id}/review", refundId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.callbackStatus").value("RECEIVED"))
                .andExpect(jsonPath("$.history[?(@.action == 'REFUND_CALLBACK_RECEIVED')]").isNotEmpty());
        flushIfTransactionActive();

        assertEquals("PROCESSING", jdbcTemplate.queryForObject(
                "SELECT refund_status FROM payment_refunds WHERE refund_id = ?", String.class, refundId));
        assertEquals("REFUND_PENDING", jdbcTemplate.queryForObject(
                "SELECT ticket_status FROM tickets WHERE ticket_id = ?", String.class, paid.ticketId()));
        assertEquals(150L, jdbcTemplate.queryForObject("""
                SELECT available_points FROM loyalty_accounts
                WHERE customer_id = (SELECT customer_id FROM reservations WHERE reservation_id = ?)
                """, Long.class, paid.reservationId()));

        mvc.perform(post("/api/v1/admin/refunds/{id}/manual-resolution", refundId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "resolution", "CONFIRMED_COMPLETED",
                                "note", "Independently verified in Daraja portal",
                                "evidenceReference", "verified-portal-case-" + UUID.randomUUID(),
                                "providerTransactionId", "REV-VERIFIED-" + UUID.randomUUID()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"));
        flushIfTransactionActive();

        assertEquals("REFUNDED", jdbcTemplate.queryForObject(
                "SELECT ticket_status FROM tickets WHERE ticket_id = ?", String.class, paid.ticketId()));
        verify(daraja, never()).reverse(anyString(), anyInt(), anyString());
        assertEquals(-1050L, jdbcTemplate.queryForObject("""
                SELECT available_points FROM loyalty_accounts
                WHERE customer_id = (SELECT customer_id FROM reservations WHERE reservation_id = ?)
                """, Long.class, paid.reservationId()));
        assertEquals(1, jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM loyalty_transactions
                WHERE reference_type = 'REFUND_EARNING' AND reference_id = ? AND transaction_type = 'REVERSED'
                """, Integer.class, refundId));
        mvc.perform(get("/api/v1/customers/me/refunds")
                        .header("Authorization", bearer(customerToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("COMPLETED"));

        long nextMatchId = createPublishedMatch(adminToken);
        MvcResult nextReservation = mvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("matchId", nextMatchId, "seatId", vvipSeatId()))))
                .andExpect(status().isCreated())
                .andReturn();
        long nextReservationId = readJson(nextReservation).path("id").asLong();
        mvc.perform(post("/api/v1/reservations/{id}/checkout", nextReservationId)
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "phoneNumber", "254712345678",
                                "pointsToRedeem", 1))))
                .andExpect(status().isConflict());

        jdbcTemplate.update("""
                INSERT INTO payments
                    (reservation_id, payment_reference, payment_method, payment_status,
                     amount, points_used, points_value, mpesa_amount, mpesa_phone_number)
                VALUES (?, ?, 'MPESA', 'SUCCESSFUL', 400, 0, 0, 400, '254712345678')
                """, nextReservationId, "PAY-" + UUID.randomUUID());
        flushIfTransactionActive();
        Long nextPaymentId = jdbcTemplate.queryForObject(
                "SELECT payment_id FROM payments WHERE reservation_id = ?", Long.class, nextReservationId);
        TransactionTemplate earningTransaction = new TransactionTemplate(transactionManager);
        earningTransaction.execute(status -> {
            loyalty.earnOnPurchase(payments.findById(nextPaymentId).orElseThrow());
            return null;
        });
        flushIfTransactionActive();
        assertEquals(-650L, jdbcTemplate.queryForObject("""
                SELECT available_points FROM loyalty_accounts
                WHERE customer_id = (SELECT customer_id FROM reservations WHERE reservation_id = ?)
                """, Long.class, paid.reservationId()));
    }

    @Test
    void rejectedRefundRestoresUnusedTicket() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String customerToken = registerCustomerToken();
        PaidTicket paid = createPaidTicket(adminToken, customerToken);

        MvcResult request = mvc.perform(post("/api/v1/payments/{id}/refund-requests", paid.paymentId())
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("reason", "Changed plans"))))
                .andExpect(status().isCreated())
                .andReturn();
        long refundId = readJson(request).path("id").asLong();
        mvc.perform(post("/api/v1/admin/refunds/{id}/reject", refundId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("reason", "Refund window has passed"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REJECTED"))
                .andExpect(jsonPath("$.reviewNote").value("Refund window has passed"));
        flushIfTransactionActive();
        assertEquals("VALID", jdbcTemplate.queryForObject(
                "SELECT ticket_status FROM tickets WHERE ticket_id = ?", String.class, paid.ticketId()));
    }

    @Test
    void customerSupportCanSubmitAndTrackRefundsButCannotApproveThem() throws Exception {
        String customerToken = registerCustomerToken();
        String supportToken = createStaffToken("CUSTOMER_SUPPORT");
        PaidTicket paid = createPaidTicket(createStaffToken("SUPER_ADMIN"), customerToken);
        Long customerId = jdbcTemplate.queryForObject("""
                SELECT customer_id FROM reservations WHERE reservation_id = ?
                """, Long.class, paid.reservationId());
        var requestBody = objectMapper.writeValueAsString(Map.of("reason", "Customer requested assistance"));

        MvcResult request = mvc.perform(post(
                                "/api/v1/admin/customers/{customerId}/payments/{paymentId}/refund-requests",
                                customerId, paid.paymentId())
                        .header("Authorization", bearer(supportToken))
                        .contentType(APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("REQUESTED"))
                .andReturn();
        long refundId = readJson(request).path("id").asLong();

        mvc.perform(post("/api/v1/admin/customers/{customerId}/payments/{paymentId}/refund-requests",
                                customerId, paid.paymentId())
                        .header("Authorization", bearer(supportToken))
                        .contentType(APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isConflict());
        mvc.perform(get("/api/v1/admin/customers/{customerId}/refunds", customerId)
                        .header("Authorization", bearer(supportToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(refundId));
        mvc.perform(post("/api/v1/admin/refunds/{id}/approve", refundId)
                        .header("Authorization", bearer(supportToken)))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/admin/refunds/{id}/reject", refundId)
                        .header("Authorization", bearer(supportToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("reason", "Support cannot reject"))))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/admin/refunds/{id}/review", refundId)
                        .header("Authorization", bearer(supportToken)))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/admin/refunds/{id}/manual-resolution", refundId)
                        .header("Authorization", bearer(supportToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "resolution", "CONFIRMED_COMPLETED",
                                "note", "Support must not resolve reversals",
                                "evidenceReference", "support-reference",
                                "providerTransactionId", "SUPPORT-REVERSAL"))))
                .andExpect(status().isForbidden());

        verify(daraja, never()).reverse(anyString(), anyInt(), anyString());
        String financeToken = createStaffToken("FINANCE_OFFICER");
        mvc.perform(post("/api/v1/admin/refunds/{id}/reject", refundId)
                        .header("Authorization", bearer(financeToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("reason", "Finance review completed"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REJECTED"));
    }

    @Test
    void financeOfficerCanManuallyResolveUncertainReversalWithRecordedEvidence() throws Exception {
        String financeToken = createStaffToken("FINANCE_OFFICER");
        String customerToken = registerCustomerToken();
        PaidTicket paid = createPaidTicket(createStaffToken("SUPER_ADMIN"), customerToken);
        MvcResult request = mvc.perform(post("/api/v1/payments/{id}/refund-requests", paid.paymentId())
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("reason", "Manual review test"))))
                .andExpect(status().isCreated())
                .andReturn();
        long refundId = readJson(request).path("id").asLong();
        jdbcTemplate.update("""
                UPDATE payment_refunds
                SET refund_status = 'PROCESSING',
                    failure_reason = 'Daraja reversal request outcome is unknown'
                WHERE refund_id = ?
                """, refundId);
        entityManager.clear();
        mvc.perform(get("/api/v1/admin/refunds/{id}/review", refundId)
                        .header("Authorization", bearer(financeToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.callbackStatus").value("NO_PROVIDER_REFERENCE"));

        mvc.perform(post("/api/v1/admin/refunds/{id}/manual-resolution", refundId)
                        .header("Authorization", bearer(financeToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "resolution", "CONFIRMED_COMPLETED",
                                "note", "Verified in Daraja portal",
                                "evidenceReference", "portal-case-" + UUID.randomUUID(),
                                "providerTransactionId", "REV-" + UUID.randomUUID()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.callbackStatus").value("NOT_RECEIVED"))
                .andExpect(jsonPath("$.history[?(@.action == 'REFUND_MANUAL_RESOLUTION')]").isNotEmpty());

        verify(daraja, never()).reverse(anyString(), anyInt(), anyString());
    }

    @Test
    void pendingPaymentWithoutQueryableCheckoutIdIsListedAndAuditedForManualReview() throws Exception {
        String financeToken = createStaffToken("FINANCE_OFFICER");
        String customerToken = registerCustomerToken();
        long matchId = createPublishedMatch(createStaffToken("SUPER_ADMIN"));
        MvcResult reservationResult = mvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "matchId", matchId, "seatId", vvipSeatId()))))
                .andExpect(status().isCreated())
                .andReturn();
        long reservationId = readJson(reservationResult).path("id").asLong();
        String reference = "PAY-" + UUID.randomUUID();
        Long paymentId = jdbcTemplate.queryForObject("""
                INSERT INTO payments
                    (reservation_id, payment_reference, payment_method, payment_status, amount,
                     points_used, points_value, mpesa_amount, mpesa_phone_number,
                     merchant_request_id, checkout_request_id)
                VALUES (?, ?, 'MPESA', 'PENDING', 1200, 0, 0, 1200,
                        '254712345678', ?, '   ')
                RETURNING payment_id
                """, Long.class, reservationId, reference, "merchant-" + UUID.randomUUID());
        jdbcTemplate.update("UPDATE reservations SET reservation_status = 'PAYMENT_PENDING' "
                + "WHERE reservation_id = ?", reservationId);
        entityManager.clear();

        mvc.perform(get("/api/v1/admin/payments/unresolved")
                        .header("Authorization", bearer(financeToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.paymentId == " + paymentId + ")].merchantRequestId")
                        .value(org.hamcrest.Matchers.hasItem(org.hamcrest.Matchers.startsWith("merchant-"))))
                .andExpect(jsonPath("$[?(@.paymentId == " + paymentId + ")].checkoutRequestId")
                        .value(org.hamcrest.Matchers.hasItem("   ")));

        mvc.perform(post("/api/v1/admin/payments/{id}/reconcile", paymentId)
                        .header("Authorization", bearer(financeToken)))
                .andExpect(status().isConflict());
        verify(daraja, never()).query(anyString());

        mvc.perform(post("/api/v1/admin/payments/{id}/manual-review", paymentId)
                        .header("Authorization", bearer(financeToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "note", "Provider checkout reference was not returned"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.history[?(@.action == 'PAYMENT_MANUAL_REVIEW')]").isNotEmpty());
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void rejectedStkPushPersistsFailureAndReleasesTheReservation() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String customerToken = registerCustomerToken();
        long matchId = createPublishedMatch(adminToken);
        long seatId = vvipSeatId();
        MvcResult reservationResult = mvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("matchId", matchId, "seatId", seatId))))
                .andExpect(status().isCreated())
                .andReturn();
        long reservationId = readJson(reservationResult).path("id").asLong();
        when(daraja.initiate(anyString(), anyInt(), anyString())).thenReturn(Map.of(
                "ResponseCode", "1",
                "ResponseDescription", "Daraja rejected the request",
                "MerchantRequestID", "merchant-rejected"));

        mvc.perform(post("/api/v1/reservations/{id}/checkout", reservationId)
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("phoneNumber", "254712345678"))))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.status").value("FAILED"));

        assertEquals("FAILED", jdbcTemplate.queryForObject("""
                SELECT payment_status FROM payments WHERE reservation_id = ?
                """, String.class, reservationId));
        assertEquals("CANCELLED", jdbcTemplate.queryForObject("""
                SELECT reservation_status FROM reservations WHERE reservation_id = ?
                """, String.class, reservationId));
        verify(daraja).initiate(anyString(), anyInt(), anyString());
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void ambiguousStkPushOutcomeRemainsPendingForManualReconciliation() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String customerToken = registerCustomerToken();
        long matchId = createPublishedMatch(adminToken);
        MvcResult reservationResult = mvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("matchId", matchId, "seatId", vvipSeatId()))))
                .andExpect(status().isCreated())
                .andReturn();
        long reservationId = readJson(reservationResult).path("id").asLong();
        when(daraja.initiate(anyString(), anyInt(), anyString()))
                .thenThrow(new ResourceAccessException("simulated network failure"));

        mvc.perform(post("/api/v1/reservations/{id}/checkout", reservationId)
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("phoneNumber", "254712345678"))))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.status").value("PENDING"));

        assertEquals("PAYMENT_PENDING", jdbcTemplate.queryForObject("""
                SELECT reservation_status FROM reservations WHERE reservation_id = ?
                """, String.class, reservationId));
        assertEquals(0, jdbcTemplate.queryForObject("""
                SELECT count(*) FROM payments
                WHERE reservation_id = ? AND checkout_request_id IS NOT NULL
                """, Integer.class, reservationId));
        assertEquals(1, jdbcTemplate.queryForObject("""
                SELECT count(*) FROM payment_reconciliations reconciliation
                JOIN payments payment ON payment.payment_id = reconciliation.payment_id
                WHERE payment.reservation_id = ? AND reconciliation.reconciliation_status = 'PENDING'
                """, Integer.class, reservationId));
    }

    @Test
    void unresolvedManualRefundReviewDoesNotResubmitReversal() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String financeToken = createStaffToken("FINANCE_OFFICER");
        String customerToken = registerCustomerToken();
        PaidTicket paid = createPaidTicket(adminToken, customerToken);
        MvcResult request = mvc.perform(post("/api/v1/payments/{id}/refund-requests", paid.paymentId())
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("reason", "Duplicate protection test"))))
                .andExpect(status().isCreated())
                .andReturn();
        long refundId = readJson(request).path("id").asLong();
        jdbcTemplate.update("""
                UPDATE payment_refunds
                SET refund_status = 'PROCESSING',
                    failure_reason = 'Daraja reversal request outcome is unknown'
                WHERE refund_id = ?
                """, refundId);
        entityManager.clear();

        mvc.perform(post("/api/v1/admin/refunds/{id}/manual-resolution", refundId)
                        .header("Authorization", bearer(financeToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "resolution", "UNRESOLVED",
                                "note", "Provider status still requires follow-up",
                                "evidenceReference", "finance-case-" + UUID.randomUUID()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PROCESSING"));

        verify(daraja, never()).reverse(anyString(), anyInt(), anyString());
    }

    private PaidTicket createPaidTicket(String adminToken, String customerToken) throws Exception {
        configureLoyalty(adminToken);
        long matchId = createPublishedMatch(adminToken);
        long seatId = vvipSeatId();
        MvcResult reservationResult = mvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("matchId", matchId, "seatId", seatId))))
                .andExpect(status().isCreated())
                .andReturn();
        long reservationId = readJson(reservationResult).path("id").asLong();
        flushIfTransactionActive();
        String reference = "PAY-" + UUID.randomUUID();
        String receipt = "Q" + UUID.randomUUID().toString().replace("-", "").substring(0, 10);
        String checkoutId = "checkout-" + UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO payments
                    (reservation_id, payment_reference, payment_method, payment_status, amount,
                     points_used, points_value, mpesa_amount, mpesa_phone_number,
                     merchant_request_id, checkout_request_id)
                VALUES (?, ?, 'MPESA', 'PENDING', 1200, 0, 0, 1200,
                        '254712345678', ?, ?)
                """, reservationId, reference, "merchant-" + UUID.randomUUID(), checkoutId);
        jdbcTemplate.update("""
                UPDATE reservations SET reservation_status = 'PAYMENT_PENDING'
                WHERE reservation_id = ?
                """, reservationId);
        entityManager.clear();

        Map<String, Object> callback = Map.of("Body", Map.of("stkCallback", Map.of(
                "CheckoutRequestID", checkoutId,
                "ResultCode", 0,
                "ResultDesc", "Payment completed",
                "CallbackMetadata", Map.of("Item", List.of(
                        Map.of("Name", "Amount", "Value", 1200),
                        Map.of("Name", "MpesaReceiptNumber", "Value", receipt),
                        Map.of("Name", "PhoneNumber", "Value", 254712345678L))))));
        mvc.perform(post("/api/v1/payments/mpesa/callback/{token}", callbackToken)
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(callback)))
                .andExpect(status().isOk());
        flushIfTransactionActive();
        paymentService.processReconciliation(checkoutId, Map.of(
                "ResponseCode", "0",
                "ResultCode", "0",
                "ResultDesc", "Authenticated Daraja query confirms payment",
                "MpesaReceiptNumber", "Q" + UUID.randomUUID()));
        flushIfTransactionActive();
        Long paymentId = jdbcTemplate.queryForObject(
                "SELECT payment_id FROM payments WHERE checkout_request_id = ?", Long.class, checkoutId);
        assertEquals("SUCCESSFUL", jdbcTemplate.queryForObject(
                "SELECT payment_status FROM payments WHERE payment_id = ?", String.class, paymentId));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT count(*) FROM tickets WHERE payment_id = ?", Integer.class, paymentId));
        Long ticketId = jdbcTemplate.queryForObject(
                "SELECT ticket_id FROM tickets WHERE payment_id = ?", Long.class, paymentId);
        return new PaidTicket(reservationId, paymentId, ticketId, reference, receipt);
    }

    private PaidTicket createPaidTicketInTransaction(String adminToken, String customerToken) {
        TransactionTemplate transaction = new TransactionTemplate(transactionManager);
        PaidTicket paid = transaction.execute(status -> {
            try {
                return createPaidTicket(adminToken, customerToken);
            } catch (Exception exception) {
                throw new IllegalStateException("Could not create the paid-ticket fixture", exception);
            }
        });
        if (paid == null) {
            throw new IllegalStateException("Paid-ticket fixture transaction returned no result");
        }
        return paid;
    }

    private void flushIfTransactionActive() {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            entityManager.flush();
        }
    }

    private void configureLoyalty(String adminToken) throws Exception {
        mvc.perform(put("/api/v1/admin/loyalty/settings")
                        .header("Authorization", bearer(adminToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "pointsPerKes", 1,
                                "kesPerPoint", 1,
                                "minimumRedemptionPoints", 1,
                                "maximumRedemptionPercentage", 100,
                                "maximumRedemptionAmount", 1200,
                                "eligiblePurchaseAmount", 0,
                                "redemptionEnabled", true,
                                "earningEnabled", true))))
                .andExpect(status().isOk());
    }

    private record PaidTicket(long reservationId, long paymentId, long ticketId,
                              String paymentReference, String receipt) {
    }
}
