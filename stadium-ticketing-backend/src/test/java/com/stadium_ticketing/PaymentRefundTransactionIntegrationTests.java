package com.stadium_ticketing;

import com.stadium_ticketing.service.MpesaDarajaService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class PaymentRefundTransactionIntegrationTests extends BackendWorkflowTestSupport {
    @Autowired
    private PlatformTransactionManager transactionManager;

    @MockitoBean
    private MpesaDarajaService daraja;

    @Test
    void processingRefundStateSurvivesEnclosingTransactionRollback() throws Exception {
        String suffix = UUID.randomUUID().toString().replace("-", "");
        String adminEmail = "refund-tx-admin-" + suffix + "@example.test";
        String financeEmail = "refund-tx-finance-" + suffix + "@example.test";
        String customerEmail = "refund-tx-customer-" + suffix + "@example.test";
        Long adminId = null;
        Long financeId = null;
        Long customerId = null;
        Long matchId = null;
        Long reservationId = null;
        Long paymentId = null;
        Long refundId = null;

        try {
            jdbc.update("""
                    INSERT INTO app_users
                        (full_name, email, phone_number, password_hash, account_type,
                         staff_role, account_status, email_verified)
                    VALUES ('Refund Transaction Admin', ?, ?, ?, 'STAFF',
                            'SUPER_ADMIN', 'ACTIVE', TRUE)
                    """, adminEmail, testPhone(), passwordEncoder.encode(TEST_PASSWORD));
            adminId = jdbc.queryForObject(
                    "SELECT user_id FROM app_users WHERE email = ?", Long.class, adminEmail);
            String adminToken = login(adminEmail);
            jdbc.update("""
                    INSERT INTO app_users
                        (full_name, email, phone_number, password_hash, account_type,
                         staff_role, account_status, email_verified)
                    VALUES ('Refund Transaction Finance', ?, ?, ?, 'STAFF',
                            'FINANCE_OFFICER', 'ACTIVE', TRUE)
                    """, financeEmail, testPhone(), passwordEncoder.encode(TEST_PASSWORD));
            financeId = jdbc.queryForObject(
                    "SELECT user_id FROM app_users WHERE email = ?", Long.class, financeEmail);
            String financeToken = login(financeEmail);

            MvcResult registration = mockMvc.perform(post("/api/v1/auth/register")
                            .contentType(APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "fullName", "Refund Transaction Customer",
                                    "email", customerEmail,
                                    "phoneNumber", testPhone(),
                                    "password", TEST_PASSWORD))))
                    .andExpect(status().isCreated())
                    .andReturn();
            String customerToken = readJson(registration).path("accessToken").asText();
            customerId = jdbc.queryForObject(
                    "SELECT user_id FROM app_users WHERE email = ?", Long.class, customerEmail);
            matchId = createPublishedMatch(adminToken);

            MvcResult reservationResult = mockMvc.perform(post("/api/v1/reservations")
                            .header("Authorization", bearer(customerToken))
                            .contentType(APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "matchId", matchId, "seatId", vvipSeatId()))))
                    .andExpect(status().isCreated())
                    .andReturn();
            reservationId = readJson(reservationResult).path("id").asLong();

            String paymentReference = "PAY-" + suffix;
            String receipt = "Q" + suffix.substring(0, 10);
            paymentId = jdbc.queryForObject("""
                    INSERT INTO payments
                        (reservation_id, payment_reference, payment_method, payment_status, amount,
                         points_used, points_value, mpesa_amount, mpesa_phone_number, mpesa_receipt_number)
                    VALUES (?, ?, 'MPESA', 'SUCCESSFUL', 1200, 0, 0, 1200,
                            '254712345678', ?)
                    RETURNING payment_id
                    """, Long.class, reservationId, paymentReference, receipt);
            refundId = jdbc.queryForObject("""
                    INSERT INTO payment_refunds
                        (payment_id, requested_by, reason, refund_status, refund_amount,
                         points_to_return, wallet_amount_to_return)
                    VALUES (?, ?, 'Outer transaction rollback test', 'REQUESTED', 1200, 0, 0)
                    RETURNING refund_id
                    """, Long.class, paymentId, customerId);

            String conversationId = "conversation-" + suffix;
            String originatorId = "originator-" + suffix;
            when(daraja.reverse(anyString(), anyInt(), anyString())).thenReturn(Map.of(
                    "ResponseCode", "0",
                    "ConversationID", conversationId,
                    "OriginatorConversationID", originatorId));

            long approvalRefundId = refundId;
            TransactionTemplate outerTransaction = new TransactionTemplate(transactionManager);
            outerTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRED);
            assertThrows(IllegalStateException.class, () -> outerTransaction.executeWithoutResult(status -> {
                try {
                    mockMvc.perform(post("/api/v1/admin/refunds/{id}/approve", approvalRefundId)
                                    .header("Authorization", bearer(financeToken)))
                            .andExpect(status().isOk());
                    mockMvc.perform(post("/api/v1/admin/refunds/{id}/approve", approvalRefundId)
                                    .header("Authorization", bearer(financeToken)))
                            .andExpect(status().isConflict());
                } catch (Exception exception) {
                    throw new IllegalStateException("Refund approval request failed", exception);
                }
                throw new IllegalStateException("Force rollback of enclosing transaction");
            }));

            assertEquals("PROCESSING", jdbc.queryForObject(
                    "SELECT refund_status FROM payment_refunds WHERE refund_id = ?",
                    String.class, refundId));
            assertEquals(conversationId, jdbc.queryForObject(
                    "SELECT provider_conversation_id FROM payment_refunds WHERE refund_id = ?",
                    String.class, refundId));
            verify(daraja).reverse(receipt, 1200, paymentReference);
        } finally {
            cleanup(adminId, financeId, customerId, matchId, reservationId, paymentId, refundId);
        }
    }

    private void cleanup(Long adminId, Long financeId, Long customerId, Long matchId,
                         Long reservationId, Long paymentId, Long refundId) {
        if (refundId != null) {
            jdbc.update("DELETE FROM audit_logs WHERE entity_type = 'PAYMENT_REFUND' AND entity_id = ?",
                    refundId);
            jdbc.update("DELETE FROM payment_refunds WHERE refund_id = ?", refundId);
        }
        if (paymentId != null) {
            jdbc.update("DELETE FROM audit_logs WHERE entity_type = 'PAYMENT' AND entity_id = ?", paymentId);
            jdbc.update("DELETE FROM payment_reconciliations WHERE payment_id = ?", paymentId);
            jdbc.update("DELETE FROM payments WHERE payment_id = ?", paymentId);
        }
        if (reservationId != null) {
            jdbc.update("DELETE FROM audit_logs WHERE entity_type = 'RESERVATION' AND entity_id = ?",
                    reservationId);
            jdbc.update("DELETE FROM reservations WHERE reservation_id = ?", reservationId);
        }
        if (matchId != null) {
            jdbc.update("DELETE FROM customer_match_entitlements WHERE customer_id = ? AND match_id = ?",
                    customerId, matchId);
            jdbc.update("DELETE FROM match_seat_inventory WHERE match_id = ?", matchId);
            jdbc.update("DELETE FROM match_ticket_prices WHERE match_id = ?", matchId);
            jdbc.update("DELETE FROM audit_logs WHERE entity_type = 'MATCH' AND entity_id = ?", matchId);
            jdbc.update("DELETE FROM matches WHERE match_id = ?", matchId);
        }
        if (customerId != null) {
            jdbc.update("""
                    DELETE FROM ticket_wallet_holds
                    WHERE credit_lot_id IN (
                        SELECT credit_lot_id FROM ticket_wallet_credit_lots
                        WHERE wallet_account_id IN (
                            SELECT wallet_account_id FROM ticket_wallet_accounts WHERE customer_id = ?))
                    """, customerId);
            jdbc.update("""
                    DELETE FROM ticket_wallet_transactions
                    WHERE wallet_account_id IN (
                        SELECT wallet_account_id FROM ticket_wallet_accounts WHERE customer_id = ?)
                    """, customerId);
            jdbc.update("""
                    DELETE FROM ticket_wallet_credit_lots
                    WHERE wallet_account_id IN (
                        SELECT wallet_account_id FROM ticket_wallet_accounts WHERE customer_id = ?)
                    """, customerId);
            jdbc.update("DELETE FROM ticket_wallet_accounts WHERE customer_id = ?", customerId);
            jdbc.update("DELETE FROM loyalty_point_holds WHERE loyalty_account_id IN "
                    + "(SELECT loyalty_account_id FROM loyalty_accounts WHERE customer_id = ?)", customerId);
            jdbc.update("DELETE FROM loyalty_transactions WHERE loyalty_account_id IN "
                    + "(SELECT loyalty_account_id FROM loyalty_accounts WHERE customer_id = ?)", customerId);
            jdbc.update("DELETE FROM loyalty_accounts WHERE customer_id = ?", customerId);
        }
        if (adminId != null || financeId != null || customerId != null) {
            jdbc.update("DELETE FROM audit_logs WHERE user_id = ? OR user_id = ? OR user_id = ?",
                    adminId, financeId, customerId);
        }
        if (adminId != null) {
            jdbc.update("DELETE FROM app_users WHERE user_id = ?", adminId);
        }
        if (financeId != null) {
            jdbc.update("DELETE FROM app_users WHERE user_id = ?", financeId);
        }
        if (customerId != null) {
            jdbc.update("DELETE FROM app_users WHERE user_id = ?", customerId);
        }
    }
}
