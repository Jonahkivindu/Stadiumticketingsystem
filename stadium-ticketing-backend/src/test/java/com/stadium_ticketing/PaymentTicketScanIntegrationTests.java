package com.stadium_ticketing;

import com.fasterxml.jackson.databind.JsonNode;
import com.stadium_ticketing.service.MpesaDarajaService;
import com.stadium_ticketing.service.PaymentService;
import com.stadium_ticketing.scheduler.TicketRolloverService;
import com.stadium_ticketing.util.QrCodeService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.ResourceAccessException;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.when;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class PaymentTicketScanIntegrationTests extends BackendWorkflowTestSupport {
    @Autowired
    private PlatformTransactionManager transactionManager;

    @Autowired
    private TicketRolloverService rollovers;

    @Autowired
    private com.stadium_ticketing.service.TicketWalletService wallet;

    @Autowired
    private QrCodeService qrCodes;

    @Autowired
    private PaymentService paymentService;

    @MockitoBean
    private MpesaDarajaService daraja;

    @Value("${mpesa.callback-token}")
    private String callbackToken;

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void ticketWalletFundsCheckoutAndReturnsOnApprovedWalletOnlyRefund() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String email = "wallet-" + UUID.randomUUID() + "@example.test";
        MvcResult registration = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Wallet Integration Customer",
                                "email", email,
                                "phoneNumber", testPhone(),
                                "password", TEST_PASSWORD))))
                .andExpect(status().isCreated())
                .andReturn();
        String customerToken = readJson(registration).path("accessToken").asText();
        Long customerId = jdbc.queryForObject(
                "SELECT user_id FROM app_users WHERE email = ?", Long.class, email);

        mockMvc.perform(post("/api/v1/admin/wallets/{customerId}/adjustments", customerId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "amount", 1200,
                                "reason", "Approved service recovery",
                                "reference", "WALLET-" + UUID.randomUUID()))))
                .andExpect(status().isCreated());

        long matchId = createPublishedMatch(adminToken);
        long seatId = vvipSeatId();
        MvcResult reservationResult = mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "matchId", matchId, "seatId", seatId))))
                .andExpect(status().isCreated())
                .andReturn();
        long reservationId = readJson(reservationResult).path("id").asLong();

        MvcResult checkout = mockMvc.perform(post("/api/v1/reservations/{id}/checkout", reservationId)
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "phoneNumber", "0712345678", "walletAmount", 1200))))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.method").value("TICKET_WALLET"))
                .andExpect(jsonPath("$.status").value("SUCCESSFUL"))
                .andExpect(jsonPath("$.walletAmount").value(1200))
                .andExpect(jsonPath("$.mpesaAmount").value(0))
                .andReturn();
        long paymentId = readJson(checkout).path("id").asLong();
        assertEquals(1, jdbc.queryForObject(
                "SELECT count(*) FROM tickets WHERE payment_id = ?", Integer.class, paymentId));
        assertEquals(0, jdbc.queryForObject("""
                SELECT COALESCE(SUM(available_amount), 0)
                FROM ticket_wallet_credit_lots lot
                JOIN ticket_wallet_accounts account
                  ON account.wallet_account_id = lot.wallet_account_id
                WHERE account.customer_id = ?
                """, BigDecimal.class, customerId).compareTo(BigDecimal.ZERO));

        MvcResult refundRequest = mockMvc.perform(post(
                                "/api/v1/payments/{paymentId}/refund-requests", paymentId)
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("reason", "Wallet refund test"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.walletAmountToReturn").value(1200))
                .andReturn();
        long refundId = readJson(refundRequest).path("id").asLong();
        mockMvc.perform(post("/api/v1/admin/refunds/{refundId}/approve", refundId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"));
        assertEquals(1, jdbc.queryForObject("""
                SELECT count(*) FROM ticket_wallet_transactions wallet_tx
                JOIN ticket_wallet_accounts account
                  ON account.wallet_account_id = wallet_tx.wallet_account_id
                WHERE account.customer_id = ?
                  AND wallet_tx.transaction_type = 'REFUND'
                  AND wallet_tx.reference_id = ?
                """, Integer.class, customerId, refundId));
        assertEquals(1, jdbc.queryForObject("""
                SELECT count(*) FROM ticket_wallet_credit_lots lot
                JOIN ticket_wallet_accounts account
                  ON account.wallet_account_id = lot.wallet_account_id
                WHERE account.customer_id = ? AND lot.credit_source = 'REFUND'
                  AND lot.source_reference_id = ?
                """, Integer.class, customerId, refundId));
        assertEquals(1, jdbc.queryForObject("""
                SELECT count(*) FROM ticket_wallet_credit_lots lot
                JOIN ticket_wallet_accounts account
                  ON account.wallet_account_id = lot.wallet_account_id
                WHERE account.customer_id = ? AND lot.credit_source = 'REFUND'
                  AND lot.available_amount = 1200
                """, Integer.class, customerId));
        assertEquals("BOOKED", jdbc.queryForObject("""
                SELECT inventory_status FROM match_seat_inventory
                WHERE match_id = ? AND seat_id = ?
                """, String.class, matchId, seatId));
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void mixedWalletLoyaltyAndMpesaRefundReversesEachContributionOnce() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String financeToken = createStaffToken("FINANCE_OFFICER");
        String email = "mixed-refund-" + UUID.randomUUID() + "@example.test";
        MvcResult registration = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Mixed Refund Customer",
                                "email", email,
                                "phoneNumber", testPhone(),
                                "password", TEST_PASSWORD))))
                .andExpect(status().isCreated())
                .andReturn();
        String customerToken = readJson(registration).path("accessToken").asText();
        Long customerId = jdbc.queryForObject(
                "SELECT user_id FROM app_users WHERE email = ?", Long.class, email);
        configureLoyalty(adminToken);
        long pointsEarnMatchId = createPublishedMatch(adminToken);
        jdbc.update("""
                UPDATE match_ticket_prices
                SET price = 400
                WHERE match_id = ?
                  AND ticket_class_id = (SELECT ticket_class_id FROM ticket_classes WHERE class_name = 'VVIP')
                """, pointsEarnMatchId);
        issuePaidTicketInTransaction(customerToken, pointsEarnMatchId);
        assertTrue(jdbc.queryForObject("""
                SELECT available_points >= 400 FROM loyalty_accounts WHERE customer_id = ?
                """, Boolean.class, customerId));
        mockMvc.perform(post("/api/v1/admin/wallets/{customerId}/adjustments", customerId)
                        .header("Authorization", bearer(financeToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "amount", 300, "reason", "Mixed refund wallet contribution",
                                "reference", "MIXED-WALLET-" + UUID.randomUUID()))))
                .andExpect(status().isCreated());

        JsonNode financialBefore = readJson(mockMvc.perform(get("/api/v1/admin/reports/financial")
                        .header("Authorization", bearer(financeToken)))
                .andExpect(status().isOk())
                .andReturn());
        long matchId = createPublishedMatch(adminToken);
        MvcResult reservationResult = mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "matchId", matchId, "seatId", vvipSeatId()))))
                .andExpect(status().isCreated())
                .andReturn();
        long reservationId = readJson(reservationResult).path("id").asLong();
        String checkoutId = "mixed-checkout-" + UUID.randomUUID();
        when(daraja.initiate(anyString(), eq(500), anyString())).thenReturn(Map.of(
                "ResponseCode", "0",
                "MerchantRequestID", "merchant-" + UUID.randomUUID(),
                "CheckoutRequestID", checkoutId));

        MvcResult checkout = mockMvc.perform(post("/api/v1/reservations/{id}/checkout", reservationId)
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "phoneNumber", "254712345678",
                                "walletAmount", 300,
                                "pointsToRedeem", 400))))
                .andReturn();
        assertEquals(202, checkout.getResponse().getStatus(),
                checkout.getResponse().getContentAsString());
        assertEquals("COMBINED", readJson(checkout).path("method").asText());
        assertEquals(300, readJson(checkout).path("walletAmount").asInt());
        assertEquals(400, readJson(checkout).path("pointsValue").asInt());
        assertEquals(500, readJson(checkout).path("mpesaAmount").asInt());
        long paymentId = readJson(checkout).path("id").asLong();
        postSuccessfulCallback(new PendingCheckout(paymentId, checkoutId, new BigDecimal("500.00")));
        assertEquals(0, jdbc.queryForObject("""
                SELECT amount - wallet_amount - points_value - mpesa_amount
                FROM payments WHERE payment_id = ?
                """, BigDecimal.class, paymentId).compareTo(BigDecimal.ZERO));

        MvcResult refundRequest = mockMvc.perform(post("/api/v1/payments/{id}/refund-requests", paymentId)
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("reason", "Mixed contribution refund"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.amount").value(500))
                .andExpect(jsonPath("$.walletAmountToReturn").value(300))
                .andExpect(jsonPath("$.pointsToReturn").value(400))
                .andReturn();
        long refundId = readJson(refundRequest).path("id").asLong();
        String conversationId = "mixed-conversation-" + UUID.randomUUID();
        String originatorId = "mixed-originator-" + UUID.randomUUID();
        when(daraja.reverse(anyString(), eq(500), anyString())).thenReturn(Map.of(
                "ResponseCode", "0",
                "ConversationID", conversationId,
                "OriginatorConversationID", originatorId));

        mockMvc.perform(post("/api/v1/admin/refunds/{id}/approve", refundId)
                        .header("Authorization", bearer(financeToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PROCESSING"));
        verify(daraja).reverse(anyString(), eq(500), anyString());

        Map<String, Object> reversalCallback = Map.of("Result", Map.of(
                "ConversationID", conversationId,
                "OriginatorConversationID", originatorId,
                "ResultCode", 0,
                "TransactionID", "REV-" + UUID.randomUUID(),
                "ResultDesc", "Reversal completed"));
        mockMvc.perform(post("/api/v1/payments/mpesa/reversal-callback/{token}", callbackToken)
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(reversalCallback)))
                .andExpect(status().isOk());

        assertEquals("PROCESSING", jdbc.queryForObject(
                "SELECT refund_status FROM payment_refunds WHERE refund_id = ?", String.class, refundId));
        mockMvc.perform(post("/api/v1/admin/refunds/{id}/manual-resolution", refundId)
                        .header("Authorization", bearer(financeToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "resolution", "CONFIRMED_COMPLETED",
                                "note", "Independently verified in Daraja portal",
                                "evidenceReference", "verified-portal-case-" + UUID.randomUUID(),
                                "providerTransactionId", "REV-VERIFIED-" + UUID.randomUUID()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"));

        assertEquals("COMPLETED", jdbc.queryForObject(
                "SELECT refund_status FROM payment_refunds WHERE refund_id = ?", String.class, refundId));
        assertEquals(0, jdbc.queryForObject("""
                SELECT COALESCE(sum(available_amount), 0)
                FROM ticket_wallet_credit_lots lot
                JOIN ticket_wallet_accounts account
                  ON account.wallet_account_id = lot.wallet_account_id
                WHERE account.customer_id = ?
                """, BigDecimal.class, customerId).compareTo(new BigDecimal("300.00")));
        assertEquals(0, jdbc.queryForObject("""
                SELECT available_points FROM loyalty_accounts WHERE customer_id = ?
                """, Long.class, customerId).compareTo(400L));
        assertEquals(2, jdbc.queryForObject("""
                SELECT count(*) FROM loyalty_transactions
                WHERE transaction_type = 'REVERSED'
                  AND reference_type IN ('REFUND_REDEMPTION', 'REFUND_EARNING')
                  AND reference_id = ?
                """, Integer.class, refundId));
        JsonNode financialAfter = readJson(mockMvc.perform(get("/api/v1/admin/reports/financial")
                        .header("Authorization", bearer(financeToken)))
                .andExpect(status().isOk())
                .andReturn());
        assertEquals(0, financialAfter.path("grossSuccessfulPaymentsKes").decimalValue()
                .subtract(financialBefore.path("grossSuccessfulPaymentsKes").decimalValue())
                .compareTo(new BigDecimal("1200.00")));
        assertEquals(0, financialAfter.path("completedRefundsKes").decimalValue()
                .subtract(financialBefore.path("completedRefundsKes").decimalValue())
                .compareTo(new BigDecimal("1200.00")));
        assertEquals(0, financialAfter.path("netRevenueKes").decimalValue()
                .compareTo(financialBefore.path("netRevenueKes").decimalValue()));

        JsonNode refundReport = readJson(mockMvc.perform(get("/api/v1/admin/reports/refunds")
                        .header("Authorization", bearer(financeToken)))
                .andExpect(status().isOk())
                .andReturn());
        assertTrue(java.util.stream.StreamSupport.stream(refundReport.spliterator(), false)
                .anyMatch(row -> row.path("status").asText().equals("COMPLETED")
                        && row.path("mpesaAmountKes").decimalValue().compareTo(new BigDecimal("500.00")) >= 0
                        && row.path("walletCreditAmountKes").decimalValue()
                        .compareTo(new BigDecimal("300.00")) >= 0
                        && row.path("loyaltyPointsReturned").asLong() >= 400));
        JsonNode sales = readJson(mockMvc.perform(get("/api/v1/admin/reports/sales")
                        .header("Authorization", bearer(financeToken)))
                .andExpect(status().isOk())
                .andReturn());
        JsonNode matchSales = findReportRow(sales, matchId);
        assertEquals(1, matchSales.path("issuedTickets").asInt());
        assertEquals(0, matchSales.path("validTickets").asInt());
        assertEquals(1, matchSales.path("refundedTickets").asInt());
    }

    @Test
    void salesAndAttendanceReportsDistinguishIssuedValidUsedAndValidatedTickets() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String customerToken = registerCustomerToken();
        String attendantToken = createStaffToken("GATE_ATTENDANT");
        JsonNode financialBefore = readJson(mockMvc.perform(get("/api/v1/admin/reports/financial")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andReturn());
        long matchId = createPublishedMatch(adminToken);
        long ticketId = issuePaidTicket(customerToken, matchId);
        JsonNode financialAfterSale = readJson(mockMvc.perform(get("/api/v1/admin/reports/financial")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andReturn());
        assertEquals(0, financialAfterSale.path("grossSuccessfulPaymentsKes").decimalValue()
                .subtract(financialBefore.path("grossSuccessfulPaymentsKes").decimalValue())
                .compareTo(new BigDecimal("1200.00")));

        JsonNode ticket = readJson(mockMvc.perform(get("/api/v1/tickets/{id}", ticketId)
                        .header("Authorization", bearer(customerToken)))
                .andExpect(status().isOk())
                .andReturn());
        mockMvc.perform(post("/api/v1/gate/scans/validate")
                        .header("Authorization", bearer(attendantToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "qrToken", ticket.path("qrToken").asText(),
                                "matchId", matchId,
                                "deviceReference", "report-test-gate"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result").value("VALID"));
        flushIfTransactionActive();

        JsonNode sales = readJson(mockMvc.perform(get("/api/v1/admin/reports/sales")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andReturn());
        JsonNode matchSales = findReportRow(sales, matchId);
        assertEquals(1, matchSales.path("issuedTickets").asInt());
        assertEquals(0, matchSales.path("validTickets").asInt());
        assertEquals(1, matchSales.path("usedTickets").asInt());
        assertEquals(1, matchSales.path("confirmedBookings").asInt());
        assertEquals(0, matchSales.path("cancelledTickets").asInt());
        assertEquals(0, matchSales.path("refundedTickets").asInt());
        assertEquals(0, matchSales.path("refundPendingTickets").asInt());

        JsonNode attendance = readJson(mockMvc.perform(get("/api/v1/admin/reports/attendance")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andReturn());
        JsonNode matchAttendance = findReportRow(attendance, matchId);
        assertEquals(1, matchAttendance.path("validatedAttendance").asInt());
        assertEquals(1, matchAttendance.path("validatedScanCount").asInt());
        assertEquals(1, matchAttendance.path("scanCount").asInt());
        assertEquals(0, matchAttendance.path("duplicateScanCount").asInt());
    }

    private JsonNode findReportRow(JsonNode rows, long matchId) {
        for (JsonNode row : rows) {
            if (row.path("matchId").asLong() == matchId) {
                return row;
            }
        }
        throw new AssertionError("No report row found for match " + matchId);
    }

    @Test
    void financeWalletAdjustmentsAreIdempotentAndAllocationLedgerBalances() throws Exception {
        String financeToken = createStaffToken("FINANCE_OFFICER");
        String supportToken = createStaffToken("CUSTOMER_SUPPORT");
        String email = "wallet-adjustment-" + UUID.randomUUID() + "@example.test";
        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Wallet Adjustment Customer",
                                "email", email,
                                "phoneNumber", testPhone(),
                                "password", TEST_PASSWORD))))
                .andExpect(status().isCreated());
        Long customerId = jdbc.queryForObject(
                "SELECT user_id FROM app_users WHERE email = ?", Long.class, email);
        String firstReference = "WALLET-ADJ-" + UUID.randomUUID();
        String secondReference = "WALLET-ADJ-" + UUID.randomUUID();
        String debitReference = "WALLET-DEBIT-" + UUID.randomUUID();

        mockMvc.perform(post("/api/v1/admin/wallets/{customerId}/adjustments", customerId)
                        .header("Authorization", bearer(financeToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "amount", 100, "reason", "First test grant", "reference", firstReference))))
                .andExpect(status().isCreated());
        mockMvc.perform(post("/api/v1/admin/wallets/{customerId}/adjustments", customerId)
                        .header("Authorization", bearer(financeToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "amount", 100, "reason", "Duplicate test grant", "reference", firstReference))))
                .andExpect(status().isConflict());
        mockMvc.perform(post("/api/v1/admin/wallets/{customerId}/adjustments", customerId)
                        .header("Authorization", bearer(financeToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "amount", 200, "reason", "Second test grant", "reference", secondReference))))
                .andExpect(status().isCreated());
        mockMvc.perform(post("/api/v1/admin/wallets/{customerId}/adjustments", customerId)
                        .header("Authorization", bearer(supportToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "amount", 50, "reason", "Support must not adjust", "reference", "SUPPORT-"
                                        + UUID.randomUUID()))))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/admin/wallets/{customerId}/adjustments", customerId)
                        .header("Authorization", bearer(financeToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "amount", -250, "reason", "Allocate debit across credit lots",
                                "reference", debitReference))))
                .andExpect(status().isCreated());
        mockMvc.perform(post("/api/v1/admin/wallets/{customerId}/adjustments", customerId)
                        .header("Authorization", bearer(financeToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "amount", -250, "reason", "Duplicate debit must not be applied",
                                "reference", debitReference))))
                .andExpect(status().isConflict());

        Long accountId = jdbc.queryForObject(
                "SELECT wallet_account_id FROM ticket_wallet_accounts WHERE customer_id = ?",
                Long.class, customerId);
        assertEquals(0, jdbc.queryForObject("""
                SELECT COALESCE(sum(available_amount), 0) FROM ticket_wallet_credit_lots
                WHERE wallet_account_id = ?
                """, BigDecimal.class, accountId).compareTo(new BigDecimal("50.00")));
        assertEquals(0, jdbc.queryForObject("""
                SELECT COALESCE(sum(amount), 0) FROM ticket_wallet_transactions
                WHERE wallet_account_id = ? AND transaction_type = 'ADJUSTMENT'
                """, BigDecimal.class, accountId).compareTo(new BigDecimal("50.00")));
        assertEquals(1, jdbc.queryForObject("""
                SELECT count(*) FROM ticket_wallet_transactions
                WHERE external_reference = ? AND transaction_type = 'ADJUSTMENT'
                """, Integer.class, debitReference));
        assertEquals(1, jdbc.queryForObject("""
                SELECT count(*) FROM audit_logs
                WHERE action = 'TICKET_WALLET_ADJUSTED' AND description LIKE ?
                """, Integer.class, "%" + debitReference + "%"));
        assertEquals(0, jdbc.queryForObject("""
                SELECT COALESCE(sum(amount), 0) FROM ticket_wallet_transactions
                WHERE wallet_account_id = ? AND reference_type = 'WALLET_ADJUSTMENT_ALLOCATION'
                  AND reason = 'Allocate debit across credit lots'
                """, BigDecimal.class, accountId).compareTo(new BigDecimal("-250.00")));
        JsonNode walletReport = readJson(mockMvc.perform(get("/api/v1/admin/reports/wallets")
                        .header("Authorization", bearer(financeToken)))
                .andExpect(status().isOk())
                .andReturn());
        assertTrue(walletReport.path("availableCreditsKes").decimalValue()
                .compareTo(new BigDecimal("50.00")) >= 0);
        assertTrue(walletReport.path("recentTransactions").isArray());
        assertTrue(walletReport.path("recentTransactions").size() >= 4);
    }

    @Test
    void walletCreditsExpireIntoTheLedgerOnce() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String email = "wallet-expiry-" + UUID.randomUUID() + "@example.test";
        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Wallet Expiry Customer",
                                "email", email,
                                "phoneNumber", testPhone(),
                                "password", TEST_PASSWORD))))
                .andExpect(status().isCreated());
        Long customerId = jdbc.queryForObject(
                "SELECT user_id FROM app_users WHERE email = ?", Long.class, email);
        mockMvc.perform(post("/api/v1/admin/wallets/{customerId}/adjustments", customerId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "amount", 500, "reason", "Credit expiry test",
                                "reference", "WALLET-EXPIRY-" + UUID.randomUUID()))))
                .andExpect(status().isCreated());
        Long creditLotId = jdbc.queryForObject("""
                SELECT lot.credit_lot_id FROM ticket_wallet_credit_lots lot
                JOIN ticket_wallet_accounts account
                  ON account.wallet_account_id = lot.wallet_account_id
                WHERE account.customer_id = ?
                """, Long.class, customerId);
        jdbc.update("""
                UPDATE ticket_wallet_credit_lots
                SET issued_at = CURRENT_TIMESTAMP - INTERVAL '2 seconds',
                    expires_at = CURRENT_TIMESTAMP - INTERVAL '1 second'
                WHERE credit_lot_id = ?
                """, creditLotId);

        wallet.expireCredits();
        wallet.expireCredits();

        assertEquals(0, jdbc.queryForObject("""
                SELECT available_amount FROM ticket_wallet_credit_lots WHERE credit_lot_id = ?
                """, BigDecimal.class, creditLotId).compareTo(BigDecimal.ZERO));
        assertEquals(0, jdbc.queryForObject("""
                SELECT expired_amount FROM ticket_wallet_credit_lots WHERE credit_lot_id = ?
                """, BigDecimal.class, creditLotId).compareTo(new BigDecimal("500.00")));
        assertEquals(1, jdbc.queryForObject("""
                SELECT count(*) FROM ticket_wallet_transactions
                WHERE credit_lot_id = ? AND transaction_type = 'EXPIRY'
                """, Integer.class, creditLotId));
    }

    @Test
    void completedUnusedTicketRollsIntoNextPublishedSalesEligibleMatch() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String customerToken = registerCustomerToken();
        List<Long> publishedMatchIds = jdbc.query("""
                SELECT match_id FROM matches WHERE publication_status = 'PUBLISHED'
                """, (rs, rowNum) -> rs.getLong(1));
        for (Long matchId : publishedMatchIds) {
            mockMvc.perform(post("/api/v1/admin/matches/{id}/unpublish", matchId)
                            .header("Authorization", bearer(adminToken)))
                    .andExpect(status().isOk());
        }
        entityManager.flush();
        long sourceMatchId = createPublishedMatch(adminToken);
        long destinationMatchId = createPublishedMatch(adminToken);

        MvcResult reservationResult = mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "matchId", sourceMatchId, "seatId", vvipSeatId()))))
                .andExpect(status().isCreated())
                .andReturn();
        long reservationId = readJson(reservationResult).path("id").asLong();
        BigDecimal amount = jdbc.queryForObject(
                "SELECT final_price FROM reservations WHERE reservation_id = ?",
                BigDecimal.class, reservationId);
        entityManager.flush();
        String checkoutId = "rollover-checkout-" + UUID.randomUUID();
        long paymentId = jdbc.queryForObject("""
                INSERT INTO payments
                    (reservation_id, payment_reference, payment_method, payment_status,
                     amount, points_used, points_value, mpesa_amount, mpesa_phone_number,
                     merchant_request_id, checkout_request_id)
                VALUES (?, ?, 'MPESA', 'PENDING', ?, 0, 0, ?, '254712345678', ?, ?)
                RETURNING payment_id
                """, Long.class, reservationId, "PAY-" + UUID.randomUUID(),
                amount, amount, "rollover-merchant-" + UUID.randomUUID(), checkoutId);
        jdbc.update("UPDATE reservations SET reservation_status = 'PAYMENT_PENDING' "
                + "WHERE reservation_id = ?", reservationId);
        entityManager.clear();
        Map<String, Object> callback = Map.of("Body", Map.of("stkCallback", Map.of(
                "CheckoutRequestID", checkoutId,
                "ResultCode", 0,
                "ResultDesc", "The service request is processed successfully",
                "CallbackMetadata", Map.of("Item", List.of(
                        Map.of("Name", "Amount", "Value", amount.intValueExact()),
                        Map.of("Name", "MpesaReceiptNumber", "Value", "R" + UUID.randomUUID()),
                        Map.of("Name", "PhoneNumber", "Value", 254712345678L))))));
        mockMvc.perform(post("/api/v1/payments/mpesa/callback/{token}", callbackToken)
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(callback)))
                .andExpect(status().isOk());
        entityManager.flush();
        reconcileSuccessful(paymentId, checkoutId);
        flushIfTransactionActive();
        assertEquals("SUCCESSFUL", jdbc.queryForObject(
                "SELECT payment_status FROM payments WHERE payment_id = ?", String.class, paymentId));
        assertEquals(1, jdbc.queryForObject(
                "SELECT count(*) FROM tickets WHERE payment_id = ?", Integer.class, paymentId));

        OffsetDateTime eventEndedAt = OffsetDateTime.now(ZoneId.of("Africa/Nairobi")).minusDays(1);
        mockMvc.perform(put("/api/v1/admin/matches/{id}", sourceMatchId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Completed rollover source",
                                "description", "Completed through the administrative lifecycle",
                                "kickoffAt", eventEndedAt.toString(),
                                "salesOpenAt", eventEndedAt.minusDays(2).toString(),
                                "salesCloseAt", eventEndedAt.minusHours(1).toString()))))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/admin/matches/{id}/complete", sourceMatchId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.matchStatus").value("COMPLETED"));
        flushIfTransactionActive();
        entityManager.clear();

        mockMvc.perform(get("/api/v1/matches/{id}", sourceMatchId))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/matches/{id}/ticket-availability", sourceMatchId))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "matchId", sourceMatchId, "seatId", vvipSeatId()))))
                .andExpect(status().isConflict());

        rollovers.processEligibleRollovers();
        entityManager.flush();

        long ticketId = jdbc.queryForObject(
                "SELECT ticket_id FROM tickets WHERE payment_id = ?", Long.class, paymentId);
        assertEquals("ROLLED_OVER", jdbc.queryForObject(
                "SELECT ticket_status FROM tickets WHERE ticket_id = ?", String.class, ticketId));
        assertEquals("CREDITED", jdbc.queryForObject("""
                SELECT rollover_status FROM ticket_rollovers WHERE source_ticket_id = ?
                """, String.class, ticketId));
        assertEquals(destinationMatchId, jdbc.queryForObject("""
                SELECT destination_match_id FROM ticket_rollovers WHERE source_ticket_id = ?
                """, Long.class, ticketId));
        assertEquals(1, jdbc.queryForObject("""
                SELECT count(*) FROM ticket_wallet_credit_lots
                WHERE rollover_ticket_id = ? AND eligible_match_id = ?
                  AND available_amount = ?
                """, Integer.class, ticketId, destinationMatchId, amount));
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void rolloverPreservesOriginalClassAndCreditsCheaperDestinationDifference() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String customerToken = registerCustomerToken();
        unpublishExistingMatches(adminToken);
        long sourceMatchId = createPublishedMatch(adminToken);
        long destinationMatchId = createPublishedMatch(adminToken);
        Long vvipClassId = jdbc.queryForObject(
                "SELECT ticket_class_id FROM ticket_classes WHERE class_name = 'VVIP'", Long.class);
        Long vipClassId = jdbc.queryForObject(
                "SELECT ticket_class_id FROM ticket_classes WHERE class_name = 'VIP'", Long.class);
        jdbc.update("UPDATE match_ticket_prices SET price = 900 WHERE match_id = ? AND ticket_class_id = ?",
                destinationMatchId, vvipClassId);
        jdbc.update("""
                INSERT INTO match_ticket_prices (match_id, ticket_class_id, price, active)
                VALUES (?, ?, 700, TRUE)
                """, destinationMatchId, vipClassId);

        long sourceTicketId = completeSourceTicket(adminToken, customerToken, sourceMatchId);
        assertEquals(vvipClassId, jdbc.queryForObject("""
                SELECT destination_ticket_class_id FROM ticket_rollovers WHERE source_ticket_id = ?
                """, Long.class, sourceTicketId));

        MvcResult reservationResult = mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "matchId", destinationMatchId, "seatId", vvipSeatId()))))
                .andExpect(status().isCreated())
                .andReturn();
        long reservationId = readJson(reservationResult).path("id").asLong();
        assertRolloverCreditAndReservation(
                sourceTicketId, reservationId, destinationMatchId, vvipClassId);
        MvcResult checkout = mockMvc.perform(post("/api/v1/reservations/{id}/checkout", reservationId)
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("phoneNumber", "0712345678"))))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.method").value("TICKET_WALLET"))
                .andExpect(jsonPath("$.walletAmount").value(900))
                .andExpect(jsonPath("$.mpesaAmount").value(0))
                .andReturn();
        long paymentId = readJson(checkout).path("id").asLong();

        assertEquals("COMPLETED", jdbc.queryForObject("""
                SELECT rollover_status FROM ticket_rollovers WHERE source_ticket_id = ?
                """, String.class, sourceTicketId));
        assertEquals(0, jdbc.queryForObject("""
                SELECT wallet_adjustment FROM ticket_rollovers WHERE source_ticket_id = ?
                """, BigDecimal.class, sourceTicketId).compareTo(new BigDecimal("300.00")));
        assertEquals(vvipClassId, jdbc.queryForObject(
                "SELECT ticket_class_id FROM tickets WHERE payment_id = ?", Long.class, paymentId));
        assertEquals(0, jdbc.queryForObject("""
                SELECT available_amount FROM ticket_wallet_credit_lots WHERE rollover_ticket_id = ?
                """, BigDecimal.class, sourceTicketId).compareTo(new BigDecimal("300.00")));
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void moreExpensiveRolloverRequiresTheCustomerToPayTheMpesaDifference() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String customerToken = registerCustomerToken();
        unpublishExistingMatches(adminToken);
        long sourceMatchId = createPublishedMatch(adminToken);
        long destinationMatchId = createPublishedMatch(adminToken);
        Long vvipClassId = jdbc.queryForObject(
                "SELECT ticket_class_id FROM ticket_classes WHERE class_name = 'VVIP'", Long.class);
        jdbc.update("UPDATE match_ticket_prices SET price = 1500 WHERE match_id = ? AND ticket_class_id = ?",
                destinationMatchId, vvipClassId);
        long sourceTicketId = completeSourceTicket(adminToken, customerToken, sourceMatchId);

        MvcResult reservationResult = mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "matchId", destinationMatchId, "seatId", vvipSeatId()))))
                .andExpect(status().isCreated())
                .andReturn();
        long reservationId = readJson(reservationResult).path("id").asLong();
        assertRolloverCreditAndReservation(
                sourceTicketId, reservationId, destinationMatchId, vvipClassId);
        String checkoutId = "rollover-difference-" + UUID.randomUUID();
        when(daraja.initiate(anyString(), eq(300), anyString())).thenReturn(Map.of(
                "ResponseCode", "0",
                "MerchantRequestID", "merchant-" + UUID.randomUUID(),
                "CheckoutRequestID", checkoutId));

        MvcResult checkout = mockMvc.perform(post("/api/v1/reservations/{id}/checkout", reservationId)
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("phoneNumber", "254712345678"))))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.method").value("COMBINED"))
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.walletAmount").value(1200))
                .andExpect(jsonPath("$.mpesaAmount").value(300))
                .andReturn();
        long paymentId = readJson(checkout).path("id").asLong();
        verify(daraja).initiate(anyString(), eq(300), anyString());

        postSuccessfulCallback(new PendingCheckout(paymentId, checkoutId, new BigDecimal("300.00")));

        assertEquals("COMPLETED", jdbc.queryForObject("""
                SELECT rollover_status FROM ticket_rollovers WHERE source_ticket_id = ?
                """, String.class, sourceTicketId));
        assertEquals(0, jdbc.queryForObject("""
                SELECT wallet_adjustment FROM ticket_rollovers WHERE source_ticket_id = ?
                """, BigDecimal.class, sourceTicketId).compareTo(new BigDecimal("-300.00")));
        assertEquals("SUCCESSFUL", jdbc.queryForObject(
                "SELECT payment_status FROM payments WHERE payment_id = ?", String.class, paymentId));
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void callbackArrivingBeforeStkResponseIsPersistedIsProcessedAfterward() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String customerToken = registerCustomerToken();
        long matchId = createPublishedMatch(adminToken);
        MvcResult reservationResult = mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("matchId", matchId, "seatId", vvipSeatId()))))
                .andExpect(status().isCreated())
                .andReturn();
        long reservationId = readJson(reservationResult).path("id").asLong();
        BigDecimal amount = jdbc.queryForObject(
                "SELECT final_price FROM reservations WHERE reservation_id = ?",
                BigDecimal.class, reservationId);
        String checkoutId = "early-callback-" + UUID.randomUUID();
        when(daraja.initiate(anyString(), anyInt(), anyString())).thenAnswer(invocation -> {
            Map<String, Object> callback = Map.of("Body", Map.of("stkCallback", Map.of(
                    "CheckoutRequestID", checkoutId,
                    "ResultCode", 0,
                    "ResultDesc", "The service request is processed successfully",
                    "CallbackMetadata", Map.of("Item", List.of(
                            Map.of("Name", "Amount", "Value", amount.intValueExact()),
                            Map.of("Name", "MpesaReceiptNumber", "Value", "EARLY" + UUID.randomUUID()),
                            Map.of("Name", "PhoneNumber", "Value", 254712345678L))))));
            mockMvc.perform(post("/api/v1/payments/mpesa/callback/{token}", callbackToken)
                            .contentType(APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(callback)))
                    .andExpect(status().isOk());
            return Map.of("ResponseCode", "0",
                    "MerchantRequestID", "merchant-" + UUID.randomUUID(),
                    "CheckoutRequestID", checkoutId);
        });

        MvcResult checkout = mockMvc.perform(post("/api/v1/reservations/{id}/checkout", reservationId)
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("phoneNumber", "254712345678"))))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andReturn();
        long paymentId = readJson(checkout).path("id").asLong();
        reconcileSuccessful(paymentId, checkoutId);

        assertEquals(1, jdbc.queryForObject(
                "SELECT count(*) FROM tickets WHERE payment_id = ?", Integer.class, paymentId));
        assertEquals(1, jdbc.queryForObject("""
                SELECT count(*) FROM payment_callback_inbox
                WHERE checkout_request_id = ? AND processed_at IS NOT NULL
                """, Integer.class, checkoutId));
        assertEquals("BOOKED", jdbc.queryForObject("""
                SELECT inventory_status FROM match_seat_inventory
                WHERE match_id = ? AND seat_id = (SELECT seat_id FROM reservations WHERE reservation_id = ?)
                """, String.class, matchId, reservationId));
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void successfulCallbackFromDifferentPhoneDoesNotIssueTicket() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String customerToken = registerCustomerToken();
        long matchId = createPublishedMatch(adminToken);
        MvcResult reservationResult = mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("matchId", matchId, "seatId", vvipSeatId()))))
                .andExpect(status().isCreated())
                .andReturn();
        long reservationId = readJson(reservationResult).path("id").asLong();
        String checkoutId = "phone-mismatch-" + UUID.randomUUID();
        when(daraja.initiate(anyString(), anyInt(), anyString())).thenReturn(Map.of(
                "ResponseCode", "0",
                "MerchantRequestID", "merchant-" + UUID.randomUUID(),
                "CheckoutRequestID", checkoutId));

        MvcResult checkout = mockMvc.perform(post("/api/v1/reservations/{id}/checkout", reservationId)
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("phoneNumber", "254712345678"))))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andReturn();
        long paymentId = readJson(checkout).path("id").asLong();
        BigDecimal amount = jdbc.queryForObject(
                "SELECT mpesa_amount FROM payments WHERE payment_id = ?", BigDecimal.class, paymentId);
        Map<String, Object> callback = Map.of("Body", Map.of("stkCallback", Map.of(
                "CheckoutRequestID", checkoutId,
                "ResultCode", 0,
                "ResultDesc", "Payment completed",
                "CallbackMetadata", Map.of("Item", List.of(
                        Map.of("Name", "Amount", "Value", amount.intValueExact()),
                        Map.of("Name", "MpesaReceiptNumber", "Value", "PHONE" + UUID.randomUUID()),
                        Map.of("Name", "PhoneNumber", "Value", 254722345678L))))));

        mockMvc.perform(post("/api/v1/payments/mpesa/callback/{token}", callbackToken)
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(callback)))
                .andExpect(status().isOk());

        assertEquals("PENDING", jdbc.queryForObject(
                "SELECT payment_status FROM payments WHERE payment_id = ?", String.class, paymentId));
        assertEquals("PAYMENT_PENDING", jdbc.queryForObject(
                "SELECT reservation_status FROM reservations WHERE reservation_id = ?",
                String.class, reservationId));
        assertEquals(0, jdbc.queryForObject(
                "SELECT count(*) FROM tickets WHERE payment_id = ?", Integer.class, paymentId));
        assertEquals("HELD", jdbc.queryForObject("""
                SELECT inventory_status FROM match_seat_inventory
                WHERE match_id = ? AND seat_id = (SELECT seat_id FROM reservations WHERE reservation_id = ?)
                """, String.class, matchId, reservationId));
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void concurrentCheckoutRequestsForSameReservationSubmitOnlyOneStkPush() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String customerToken = registerCustomerToken();
        long matchId = createPublishedMatch(adminToken);
        MvcResult reservationResult = mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("matchId", matchId, "seatId", vvipSeatId()))))
                .andExpect(status().isCreated())
                .andReturn();
        long reservationId = readJson(reservationResult).path("id").asLong();
        CountDownLatch providerCallStarted = new CountDownLatch(1);
        CountDownLatch allowProviderResponse = new CountDownLatch(1);
        when(daraja.initiate(anyString(), anyInt(), anyString())).thenAnswer(invocation -> {
            providerCallStarted.countDown();
            if (!allowProviderResponse.await(10, TimeUnit.SECONDS)) {
                throw new IllegalStateException("Test provider response wait timed out");
            }
            return Map.of("ResponseCode", "0",
                    "MerchantRequestID", "merchant-" + UUID.randomUUID(),
                    "CheckoutRequestID", "concurrent-" + UUID.randomUUID());
        });

        ExecutorService worker = Executors.newSingleThreadExecutor();
        try {
            Future<MvcResult> firstCheckout = worker.submit(() ->
                    mockMvc.perform(post("/api/v1/reservations/{id}/checkout", reservationId)
                                    .header("Authorization", bearer(customerToken))
                                    .contentType(APPLICATION_JSON)
                                    .content(objectMapper.writeValueAsString(
                                            Map.of("phoneNumber", "254712345678"))))
                            .andReturn());
            assertTrue(providerCallStarted.await(10, TimeUnit.SECONDS));
            mockMvc.perform(post("/api/v1/reservations/{id}/checkout", reservationId)
                            .header("Authorization", bearer(customerToken))
                            .contentType(APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(
                                    Map.of("phoneNumber", "254712345678"))))
                    .andExpect(status().isConflict());
            allowProviderResponse.countDown();
            assertEquals(202, firstCheckout.get(10, TimeUnit.SECONDS).getResponse().getStatus());
        } finally {
            allowProviderResponse.countDown();
            worker.shutdownNow();
        }

        verify(daraja, times(1)).initiate(anyString(), anyInt(), anyString());
        assertEquals(1, jdbc.queryForObject(
                "SELECT count(*) FROM payments WHERE reservation_id = ?", Integer.class, reservationId));
        assertEquals("PAYMENT_PENDING", jdbc.queryForObject(
                "SELECT reservation_status FROM reservations WHERE reservation_id = ?", String.class,
                reservationId));
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void uncertainStkOutcomePreservesWalletAndLoyaltyHolds() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String email = "uncertain-checkout-" + UUID.randomUUID() + "@example.test";
        MvcResult registration = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Uncertain Checkout Customer",
                                "email", email,
                                "phoneNumber", testPhone(),
                                "password", TEST_PASSWORD))))
                .andExpect(status().isCreated())
                .andReturn();
        String customerToken = readJson(registration).path("accessToken").asText();
        Long customerId = jdbc.queryForObject(
                "SELECT user_id FROM app_users WHERE email = ?", Long.class, email);
        configureLoyalty(adminToken);
        long pointsMatchId = createPublishedMatch(adminToken);
        jdbc.update("""
                UPDATE match_ticket_prices SET price = 400
                WHERE match_id = ?
                  AND ticket_class_id = (
                      SELECT ticket_class_id FROM ticket_classes WHERE class_name = 'VVIP')
                """, pointsMatchId);
        issuePaidTicketInTransaction(customerToken, pointsMatchId);
        mockMvc.perform(post("/api/v1/admin/wallets/{customerId}/adjustments", customerId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "amount", 300,
                                "reason", "Uncertain checkout hold test",
                                "reference", "UNCERTAIN-" + UUID.randomUUID()))))
                .andExpect(status().isCreated());

        long matchId = createPublishedMatch(adminToken);
        MvcResult reservationResult = mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("matchId", matchId, "seatId", vvipSeatId()))))
                .andExpect(status().isCreated())
                .andReturn();
        long reservationId = readJson(reservationResult).path("id").asLong();
        when(daraja.initiate(anyString(), eq(500), anyString()))
                .thenThrow(new ResourceAccessException("simulated provider timeout"));

        MvcResult checkout = mockMvc.perform(post("/api/v1/reservations/{id}/checkout", reservationId)
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "phoneNumber", "254712345678",
                                "walletAmount", 300,
                                "pointsToRedeem", 400))))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.walletAmount").value(300))
                .andExpect(jsonPath("$.pointsValue").value(400))
                .andExpect(jsonPath("$.mpesaAmount").value(500))
                .andReturn();
        long paymentId = readJson(checkout).path("id").asLong();

        assertEquals("PAYMENT_PENDING", jdbc.queryForObject(
                "SELECT reservation_status FROM reservations WHERE reservation_id = ?",
                String.class, reservationId));
        assertEquals("HELD", jdbc.queryForObject("""
                SELECT inventory_status FROM match_seat_inventory
                WHERE match_id = ? AND seat_id = (
                    SELECT seat_id FROM reservations WHERE reservation_id = ?)
                """, String.class, matchId, reservationId));
        assertEquals("RESERVED", jdbc.queryForObject("""
                SELECT hold_status FROM ticket_wallet_holds WHERE reservation_id = ?
                """, String.class, reservationId));
        assertEquals("RESERVED", jdbc.queryForObject("""
                SELECT hold_status FROM loyalty_point_holds WHERE reservation_id = ?
                """, String.class, reservationId));
        assertEquals("PENDING", jdbc.queryForObject(
                "SELECT payment_status FROM payments WHERE payment_id = ?", String.class, paymentId));
        assertEquals(0, jdbc.queryForObject(
                "SELECT count(*) FROM tickets WHERE payment_id = ?", Integer.class, paymentId));
    }

    @Test
    void cancelledRolloverDestinationRequeuesAndRetargetsTheExistingCredit() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String customerToken = registerCustomerToken();
        jdbc.update("UPDATE matches SET publication_status = 'UNPUBLISHED' "
                + "WHERE publication_status = 'PUBLISHED'");
        long sourceMatchId = createPublishedMatch(adminToken);
        long firstDestinationId = createPublishedMatch(adminToken);
        long sourceTicketId = completeSourceTicket(adminToken, customerToken, sourceMatchId);
        assertEquals(firstDestinationId, jdbc.queryForObject("""
                SELECT destination_match_id FROM ticket_rollovers WHERE source_ticket_id = ?
                """, Long.class, sourceTicketId));
        Long originalCreditLotId = jdbc.queryForObject("""
                SELECT credit_lot_id FROM ticket_rollovers WHERE source_ticket_id = ?
                """, Long.class, sourceTicketId);
        assertEquals("CREDITED", jdbc.queryForObject("""
                SELECT rollover_status FROM ticket_rollovers WHERE source_ticket_id = ?
                """, String.class, sourceTicketId));

        mockMvc.perform(post("/api/v1/admin/matches/{id}/cancel", firstDestinationId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk());
        entityManager.flush();
        rollovers.processEligibleRollovers();

        assertEquals("PENDING", jdbc.queryForObject("""
                SELECT rollover_status FROM ticket_rollovers WHERE source_ticket_id = ?
                """, String.class, sourceTicketId));
        assertNull(jdbc.queryForObject("""
                SELECT destination_match_id FROM ticket_rollovers WHERE source_ticket_id = ?
                """, Long.class, sourceTicketId));
        assertEquals("ROLLOVER_PENDING", jdbc.queryForObject(
                "SELECT ticket_status FROM tickets WHERE ticket_id = ?", String.class, sourceTicketId));
        assertEquals(originalCreditLotId, jdbc.queryForObject("""
                SELECT credit_lot_id FROM ticket_rollovers WHERE source_ticket_id = ?
                """, Long.class, sourceTicketId));
        assertEquals(0, jdbc.queryForObject("""
                SELECT available_amount FROM ticket_wallet_credit_lots WHERE credit_lot_id = ?
                """, BigDecimal.class, originalCreditLotId).compareTo(new BigDecimal("1200.00")));

        rollovers.processEligibleRollovers();
        assertEquals(1, jdbc.queryForObject("""
                SELECT count(*) FROM audit_logs
                WHERE action = 'TICKET_ROLLOVER_DESTINATION_CANCELLED'
                  AND entity_id = (SELECT rollover_id FROM ticket_rollovers WHERE source_ticket_id = ?)
                """, Integer.class, sourceTicketId));

        long nextDestinationId = createPublishedMatch(adminToken);
        rollovers.processEligibleRollovers();
        entityManager.flush();
        rollovers.processEligibleRollovers();

        assertEquals("CREDITED", jdbc.queryForObject("""
                SELECT rollover_status FROM ticket_rollovers WHERE source_ticket_id = ?
                """, String.class, sourceTicketId));
        assertEquals(nextDestinationId, jdbc.queryForObject("""
                SELECT destination_match_id FROM ticket_rollovers WHERE source_ticket_id = ?
                """, Long.class, sourceTicketId));
        assertEquals(originalCreditLotId, jdbc.queryForObject("""
                SELECT credit_lot_id FROM ticket_rollovers WHERE source_ticket_id = ?
                """, Long.class, sourceTicketId));
        assertEquals(1, jdbc.queryForObject("""
                SELECT count(*) FROM ticket_wallet_credit_lots WHERE rollover_ticket_id = ?
                """, Integer.class, sourceTicketId));
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void callbackIssuesTicketPdfAndQrCannotBeUsedTwice() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String customerToken = registerCustomerToken();
        String attendantToken = createStaffToken("GATE_ATTENDANT");
        configureLoyalty(adminToken);

        long matchId = createPublishedMatch(adminToken);
        long seatId = vvipSeatId();
        MvcResult reservationResult = mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("matchId", matchId, "seatId", seatId))))
                .andExpect(status().isCreated())
                .andReturn();
        long reservationId = readJson(reservationResult).path("id").asLong();
        flushIfTransactionActive();
        BigDecimal amount = jdbc.queryForObject(
                "SELECT final_price FROM reservations WHERE reservation_id = ?",
                BigDecimal.class, reservationId);
        String checkoutId = "test-checkout-" + UUID.randomUUID();
        long paymentId = jdbc.queryForObject("""
                INSERT INTO payments
                    (reservation_id, payment_reference, payment_method, payment_status,
                     amount, points_used, points_value, mpesa_amount, mpesa_phone_number,
                     merchant_request_id, checkout_request_id)
                VALUES (?, ?, 'MPESA', 'PENDING', ?, 0, 0, ?, '254712345678', ?, ?)
                RETURNING payment_id
                """, Long.class, reservationId, "PAY-" + UUID.randomUUID(),
                amount, amount, "test-merchant-" + UUID.randomUUID(), checkoutId);
        jdbc.update("UPDATE reservations SET reservation_status = 'PAYMENT_PENDING' WHERE reservation_id = ?",
                reservationId);
        entityManager.clear();

        Map<String, Object> callback = Map.of("Body", Map.of("stkCallback", Map.of(
                "CheckoutRequestID", checkoutId,
                "ResultCode", 0,
                "ResultDesc", "The service request is processed successfully",
                "CallbackMetadata", Map.of("Item", List.of(
                        Map.of("Name", "Amount", "Value", amount.intValueExact()),
                        Map.of("Name", "MpesaReceiptNumber", "Value", "Q" + UUID.randomUUID()),
                        Map.of("Name", "PhoneNumber", "Value", 254712345678L))))));
        mockMvc.perform(post("/api/v1/payments/mpesa/callback/{token}", "invalid-test-token")
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(callback)))
                .andExpect(status().isUnauthorized());
        assertEquals("PENDING", jdbc.queryForObject(
                "SELECT payment_status FROM payments WHERE payment_id = ?", String.class, paymentId));

        mockMvc.perform(post("/api/v1/payments/mpesa/callback/{token}", callbackToken)
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(callback)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ResultCode").value("0"));
        mockMvc.perform(post("/api/v1/payments/mpesa/callback/{token}", callbackToken)
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(callback)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ResultCode").value("0"));
        flushIfTransactionActive();
        reconcileSuccessful(paymentId, checkoutId);
        flushIfTransactionActive();
        assertEquals("SUCCESSFUL", jdbc.queryForObject(
                "SELECT payment_status FROM payments WHERE payment_id = ?", String.class, paymentId));
        assertEquals("CONFIRMED", jdbc.queryForObject(
                "SELECT reservation_status FROM reservations WHERE reservation_id = ?",
                String.class, reservationId));
        assertEquals("MATCHED", jdbc.queryForObject("""
                SELECT reconciliation_status
                FROM payment_reconciliations
                WHERE reconciliation_id = (
                    SELECT MAX(latest.reconciliation_id)
                    FROM payment_reconciliations latest
                    WHERE latest.payment_id = ?
                )
                """, String.class, paymentId));
        assertEquals(1, jdbc.queryForObject("""
                SELECT count(*)
                FROM payment_reconciliations
                WHERE payment_id = ? AND reconciliation_status = 'MATCHED'
                """, Integer.class, paymentId));
        assertEquals(1, jdbc.queryForObject("""
                SELECT count(*) FROM payment_callback_inbox
                WHERE checkout_request_id = ? AND processed_at IS NOT NULL
                """, Integer.class, checkoutId));

        long ticketId = jdbc.queryForObject(
                "SELECT ticket_id FROM tickets WHERE payment_id = ?", Long.class, paymentId);
        assertEquals(1, jdbc.queryForObject(
                "SELECT count(*) FROM tickets WHERE payment_id = ?", Integer.class, paymentId));
        MvcResult pdfResult = mockMvc.perform(get("/api/v1/tickets/{id}/download", ticketId)
                        .header("Authorization", bearer(customerToken)))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andReturn();
        byte[] pdf = pdfResult.getResponse().getContentAsByteArray();
        assertTrue(pdf.length > 100);
        assertTrue(new String(pdf, 0, 4, java.nio.charset.StandardCharsets.US_ASCII).startsWith("%PDF"));

        MvcResult ticketResult = mockMvc.perform(get("/api/v1/tickets/{id}", ticketId)
                        .header("Authorization", bearer(customerToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("VALID"))
                .andReturn();
        JsonNode ticket = readJson(ticketResult);
        String qrToken = ticket.path("qrToken").asText();
        assertTrue(qrCodes.hashToken(qrToken).length() > 0);

        Map<String, Object> scanRequest = Map.of(
                "qrToken", qrToken,
                "matchId", matchId,
                "deviceReference", "integration-gate");
        mockMvc.perform(post("/api/v1/gate/scans/validate")
                        .header("Authorization", bearer(attendantToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "qrToken", qrToken,
                                "deviceReference", "integration-gate"))))
                .andExpect(status().isUnprocessableEntity());
        mockMvc.perform(post("/api/v1/gate/scans/validate")
                        .header("Authorization", bearer(attendantToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "qrToken", qrToken,
                                "matchId", matchId + 1,
                                "deviceReference", "integration-gate"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result").value("WRONG_MATCH"));

        mockMvc.perform(post("/api/v1/admin/matches/{id}/postpone", matchId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/gate/scans/validate")
                        .header("Authorization", bearer(attendantToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(scanRequest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result").value("MATCH_POSTPONED"));
        assertEquals("VALID", jdbc.queryForObject(
                "SELECT ticket_status FROM tickets WHERE ticket_id = ?", String.class, ticketId));

        OffsetDateTime rescheduleNow = OffsetDateTime.now();
        mockMvc.perform(put("/api/v1/admin/matches/{id}/reschedule", matchId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "kickoffAt", rescheduleNow.plusDays(4).toString(),
                                "salesOpenAt", rescheduleNow.minusHours(1).toString(),
                                "salesCloseAt", rescheduleNow.plusDays(3).toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.matchStatus").value("SCHEDULED"));

        mockMvc.perform(post("/api/v1/gate/scans/validate")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(scanRequest)))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/gate/scans/validate")
                        .header("Authorization", bearer(attendantToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(scanRequest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result").value("VALID"));
        flushIfTransactionActive();
        mockMvc.perform(post("/api/v1/gate/scans/validate")
                        .header("Authorization", bearer(attendantToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(scanRequest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result").value("ALREADY_USED"));
        mockMvc.perform(get("/api/v1/tickets/{id}/status", ticketId)
                        .header("Authorization", bearer(customerToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("USED"));

        mockMvc.perform(get("/api/v1/customers/me/loyalty")
                        .header("Authorization", bearer(customerToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.availablePoints").value(amount.intValueExact()));
        mockMvc.perform(get("/api/v1/admin/reports")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ticketsSold").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.ticketsScanned").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));
        mockMvc.perform(get("/api/v1/admin/audit-logs")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(org.hamcrest.Matchers.greaterThan(0)));

        long secondMatchId = createPublishedMatch(adminToken);
        long secondSeatId = vvipSeatId();
        MvcResult secondReservation = mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("matchId", secondMatchId, "seatId", secondSeatId))))
                .andExpect(status().isCreated())
                .andReturn();
        long secondReservationId = readJson(secondReservation).path("id").asLong();
        mockMvc.perform(post("/api/v1/reservations/{id}/checkout", secondReservationId)
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "phoneNumber", "254712345678",
                                "pointsToRedeem", amount.longValueExact()))))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.method").value("LOYALTY_POINTS"))
                .andExpect(jsonPath("$.status").value("SUCCESSFUL"));
        mockMvc.perform(get("/api/v1/customers/me/loyalty")
                        .header("Authorization", bearer(customerToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.availablePoints").value(0))
                .andExpect(jsonPath("$.totalRedeemedPoints").value(amount.intValueExact()));
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void gateRejectsCancelledAndCompletedMatchTickets() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String customerToken = registerCustomerToken();
        String attendantToken = createStaffToken("GATE_ATTENDANT");

        long cancelledMatchId = createPublishedMatch(adminToken);
        long cancelledTicketId = issuePaidTicket(customerToken, cancelledMatchId);
        mockMvc.perform(post("/api/v1/admin/matches/{id}/cancel", cancelledMatchId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk());
        flushIfTransactionActive();
        entityManager.clear();
        MvcResult cancelledTicket = mockMvc.perform(get(
                                "/api/v1/tickets/{id}", cancelledTicketId)
                        .header("Authorization", bearer(customerToken)))
                .andExpect(status().isOk())
                .andReturn();
        String cancelledQr = readJson(cancelledTicket).path("qrToken").asText();
        mockMvc.perform(post("/api/v1/gate/scans/validate")
                        .header("Authorization", bearer(attendantToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "qrToken", cancelledQr, "matchId", cancelledMatchId))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result").value("MATCH_CANCELLED"));
        assertEquals("VALID", jdbc.queryForObject(
                "SELECT ticket_status FROM tickets WHERE ticket_id = ?", String.class, cancelledTicketId));
        JsonNode cancelledSales = readJson(mockMvc.perform(get("/api/v1/admin/reports/sales")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andReturn());
        assertEquals(0, findReportRow(cancelledSales, cancelledMatchId).path("validTickets").asInt());
        assertEquals(1, findReportRow(cancelledSales, cancelledMatchId)
                .path("validStatusTicketsOnInactiveMatches").asInt());

        long completedMatchId = createPublishedMatch(adminToken);
        long completedTicketId = issuePaidTicket(customerToken, completedMatchId);
        setKickoffInPast(adminToken, completedMatchId);
        mockMvc.perform(post("/api/v1/admin/matches/{id}/complete", completedMatchId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.matchStatus").value("COMPLETED"));
        flushIfTransactionActive();
        entityManager.clear();
        MvcResult completedTicket = mockMvc.perform(get(
                                "/api/v1/tickets/{id}", completedTicketId)
                        .header("Authorization", bearer(customerToken)))
                .andExpect(status().isOk())
                .andReturn();
        String completedQr = readJson(completedTicket).path("qrToken").asText();
        mockMvc.perform(post("/api/v1/gate/scans/validate")
                        .header("Authorization", bearer(attendantToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "qrToken", completedQr, "matchId", completedMatchId))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result").value("MATCH_COMPLETED"));
        assertEquals("VALID", jdbc.queryForObject(
                "SELECT ticket_status FROM tickets WHERE ticket_id = ?", String.class, completedTicketId));
    }

    @Test
    void successfulCallbackAfterMatchCancellationDoesNotIssueTicket() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String customerToken = registerCustomerToken();
        long matchId = createPublishedMatch(adminToken);
        PendingCheckout checkout = createPendingCheckout(customerToken, matchId);

        mockMvc.perform(post("/api/v1/admin/matches/{id}/cancel", matchId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk());
        flushIfTransactionActive();
        entityManager.clear();

        postSuccessfulCallback(checkout);
        entityManager.flush();

        assertEquals("SUCCESSFUL", jdbc.queryForObject(
                "SELECT payment_status FROM payments WHERE payment_id = ?", String.class, checkout.paymentId()));
        assertEquals("CANCELLED", jdbc.queryForObject("""
                SELECT reservation_status FROM reservations
                WHERE reservation_id = (SELECT reservation_id FROM payments WHERE payment_id = ?)
                """, String.class, checkout.paymentId()));
        assertEquals(0, jdbc.queryForObject(
                "SELECT count(*) FROM tickets WHERE payment_id = ?", Integer.class, checkout.paymentId()));
        assertEquals("PENDING", jdbc.queryForObject("""
                SELECT reconciliation_status
                FROM payment_reconciliations
                WHERE reconciliation_id = (
                    SELECT MAX(latest.reconciliation_id)
                    FROM payment_reconciliations latest
                    WHERE latest.payment_id = ?
                )
                """, String.class, checkout.paymentId()));
    }

    @Test
    void failedCallbackAloneDoesNotReleaseReservationOrMarkPaymentFailed() throws Exception {
        String customerToken = registerCustomerToken();
        long matchId = createPublishedMatch(createStaffToken("SUPER_ADMIN"));
        PendingCheckout checkout = createPendingCheckout(customerToken, matchId);
        Map<String, Object> callback = Map.of("Body", Map.of("stkCallback", Map.of(
                "CheckoutRequestID", checkout.checkoutId(),
                "ResultCode", 1032,
                "ResultDesc", "Request cancelled by the user")));

        for (int attempt = 0; attempt < 2; attempt++) {
            mockMvc.perform(post("/api/v1/payments/mpesa/callback/{token}", callbackToken)
                            .contentType(APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(callback)))
                    .andExpect(status().isOk());
        }
        entityManager.flush();

        assertEquals("PENDING", jdbc.queryForObject(
                "SELECT payment_status FROM payments WHERE payment_id = ?",
                String.class, checkout.paymentId()));
        assertEquals("PAYMENT_PENDING", jdbc.queryForObject("""
                SELECT reservation_status FROM reservations
                WHERE reservation_id = (SELECT reservation_id FROM payments WHERE payment_id = ?)
                """, String.class, checkout.paymentId()));
        assertEquals(0, jdbc.queryForObject(
                "SELECT count(*) FROM tickets WHERE payment_id = ?",
                Integer.class, checkout.paymentId()));
        assertEquals("HELD", jdbc.queryForObject("""
                SELECT inventory_status FROM match_seat_inventory
                WHERE match_id = ? AND seat_id = (
                    SELECT seat_id FROM reservations
                    WHERE reservation_id = (
                        SELECT reservation_id FROM payments WHERE payment_id = ?
                    )
                )
                """, String.class, matchId, checkout.paymentId()));
        assertEquals("RESERVED", jdbc.queryForObject("""
                SELECT entitlement.entitlement_status
                FROM customer_match_entitlements entitlement
                JOIN reservations reservation
                  ON reservation.entitlement_id = entitlement.entitlement_id
                WHERE reservation.reservation_id = (
                    SELECT reservation_id FROM payments WHERE payment_id = ?
                )
                """, String.class, checkout.paymentId()));
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void oneCustomerCanPurchaseTwoDifferentSeatsForOneMatch() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String customerToken = registerCustomerToken();
        String otherCustomerToken = registerCustomerToken();
        long matchId = createPublishedMatch(adminToken);
        List<Long> seatIds = jdbc.query("""
                SELECT seat.seat_id
                FROM seats seat
                JOIN seat_rows sr ON sr.row_id = seat.row_id
                JOIN sections sec ON sec.section_id = sr.section_id
                JOIN ticket_classes tc ON tc.ticket_class_id = sec.ticket_class_id
                WHERE tc.class_name = 'VVIP' AND seat.seat_status = 'ACTIVE'
                ORDER BY seat.seat_id
                LIMIT 2
                """, (rs, rowNum) -> rs.getLong(1));
        assertEquals(2, seatIds.size());

        PendingCheckout first = createPendingCheckout(customerToken, matchId, seatIds.get(0));
        PendingCheckout second = createPendingCheckout(customerToken, matchId, seatIds.get(1));
        postSuccessfulCallback(first);
        postSuccessfulCallback(second);

        assertEquals(2, jdbc.queryForObject(
                "SELECT count(*) FROM tickets WHERE match_id = ?", Integer.class, matchId));
        assertEquals(1, jdbc.queryForObject(
                "SELECT count(DISTINCT customer_id) FROM tickets WHERE match_id = ?",
                Integer.class, matchId));
        assertEquals(2, jdbc.queryForObject(
                "SELECT count(DISTINCT seat_id) FROM tickets WHERE match_id = ?",
                Integer.class, matchId));
        assertEquals(2, jdbc.queryForObject("""
                SELECT count(*) FROM customer_match_entitlements
                WHERE match_id = ? AND seat_id IN (?, ?) AND entitlement_status = 'OWNED'
                """, Integer.class, matchId, seatIds.get(0), seatIds.get(1)));
        assertEquals(2, jdbc.queryForObject("""
                SELECT count(*) FROM match_seat_inventory
                WHERE match_id = ? AND seat_id IN (?, ?) AND inventory_status = 'BOOKED'
                """, Integer.class, matchId, seatIds.get(0), seatIds.get(1)));

        for (String token : List.of(customerToken, otherCustomerToken)) {
            mockMvc.perform(post("/api/v1/reservations")
                            .header("Authorization", bearer(token))
                            .contentType(APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(
                                    Map.of("matchId", matchId, "seatId", seatIds.get(0)))))
                    .andExpect(status().isConflict());
        }
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void concurrentCustomersCannotOversellOneSeat() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String firstCustomerToken = registerCustomerToken();
        String secondCustomerToken = registerCustomerToken();
        long matchId = createPublishedMatch(adminToken);
        long seatId = vvipSeatId();
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService workers = Executors.newFixedThreadPool(2);

        try {
            Future<Integer> first = workers.submit(() ->
                    reserveConcurrently(firstCustomerToken, matchId, seatId, ready, start));
            Future<Integer> second = workers.submit(() ->
                    reserveConcurrently(secondCustomerToken, matchId, seatId, ready, start));
            assertTrue(ready.await(10, TimeUnit.SECONDS));
            start.countDown();
            List<Integer> statuses = List.of(
                    first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS));

            assertEquals(1, statuses.stream().filter(statusCode -> statusCode == 201).count());
            assertEquals(1, statuses.stream().filter(statusCode -> statusCode == 409).count());
            assertEquals(1, jdbc.queryForObject("""
                    SELECT count(*) FROM reservations
                    WHERE match_id = ? AND seat_id = ?
                      AND reservation_status IN ('HELD', 'PAYMENT_PENDING', 'CONFIRMED')
                    """, Integer.class, matchId, seatId));
            assertEquals("HELD", jdbc.queryForObject("""
                    SELECT inventory_status FROM match_seat_inventory
                    WHERE match_id = ? AND seat_id = ?
                    """, String.class, matchId, seatId));
        } finally {
            start.countDown();
            workers.shutdownNow();
        }
    }

    private long issuePaidTicket(String customerToken, long matchId) throws Exception {
        PendingCheckout checkout = createPendingCheckout(customerToken, matchId);
        postSuccessfulCallback(checkout);
        flushIfTransactionActive();
        return jdbc.queryForObject(
                "SELECT ticket_id FROM tickets WHERE payment_id = ?", Long.class, checkout.paymentId());
    }

    private long issuePaidTicketInTransaction(String customerToken, long matchId) {
        TransactionTemplate transaction = new TransactionTemplate(transactionManager);
        Long ticketId = transaction.execute(status -> {
            try {
                return issuePaidTicket(customerToken, matchId);
            } catch (Exception exception) {
                throw new IllegalStateException("Could not create the paid-ticket fixture", exception);
            }
        });
        if (ticketId == null) {
            throw new IllegalStateException("Paid-ticket fixture transaction returned no ticket");
        }
        return ticketId;
    }

    private long completeSourceTicket(String adminToken, String customerToken, long sourceMatchId)
            throws Exception {
        long sourceTicketId = issuePaidTicket(customerToken, sourceMatchId);
        setKickoffInPast(adminToken, sourceMatchId);
        mockMvc.perform(post("/api/v1/admin/matches/{id}/complete", sourceMatchId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.matchStatus").value("COMPLETED"));
        flushIfTransactionActive();
        rollovers.processEligibleRollovers();
        flushIfTransactionActive();
        entityManager.clear();
        assertEquals(1, jdbc.queryForObject("""
                SELECT count(*) FROM ticket_rollovers WHERE source_ticket_id = ?
                """, Integer.class, sourceTicketId),
                "A completed unused source ticket should have a rollover record");
        return sourceTicketId;
    }

    private void unpublishExistingMatches(String adminToken) throws Exception {
        List<Long> publishedMatchIds = jdbc.query("""
                SELECT match_id FROM matches WHERE publication_status = 'PUBLISHED'
                """, (rs, rowNum) -> rs.getLong(1));
        for (Long matchId : publishedMatchIds) {
            mockMvc.perform(post("/api/v1/admin/matches/{id}/unpublish", matchId)
                            .header("Authorization", bearer(adminToken)))
                    .andExpect(status().isOk());
        }
        flushIfTransactionActive();
    }

    private void flushIfTransactionActive() {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            entityManager.flush();
        }
    }

    private void assertRolloverCreditAndReservation(
            long sourceTicketId, long reservationId, long destinationMatchId, long ticketClassId) {
        Long customerId = jdbc.queryForObject(
                "SELECT customer_id FROM tickets WHERE ticket_id = ?", Long.class, sourceTicketId);
        assertEquals(ticketClassId, jdbc.queryForObject(
                "SELECT ticket_class_id FROM tickets WHERE ticket_id = ?", Long.class, sourceTicketId));
        assertEquals("CREDITED", jdbc.queryForObject("""
                SELECT rollover_status FROM ticket_rollovers WHERE source_ticket_id = ?
                """, String.class, sourceTicketId));
        assertEquals(customerId, jdbc.queryForObject("""
                SELECT customer_id FROM ticket_rollovers WHERE source_ticket_id = ?
                """, Long.class, sourceTicketId));
        assertEquals(destinationMatchId, jdbc.queryForObject("""
                SELECT destination_match_id FROM ticket_rollovers WHERE source_ticket_id = ?
                """, Long.class, sourceTicketId));
        assertEquals(ticketClassId, jdbc.queryForObject("""
                SELECT destination_ticket_class_id FROM ticket_rollovers WHERE source_ticket_id = ?
                """, Long.class, sourceTicketId));

        Long creditLotId = jdbc.queryForObject("""
                SELECT credit_lot_id FROM ticket_rollovers WHERE source_ticket_id = ?
                """, Long.class, sourceTicketId);
        assertEquals(customerId, jdbc.queryForObject("""
                SELECT account.customer_id
                FROM ticket_wallet_credit_lots lot
                JOIN ticket_wallet_accounts account
                  ON account.wallet_account_id = lot.wallet_account_id
                WHERE lot.credit_lot_id = ?
                """, Long.class, creditLotId));
        assertEquals(sourceTicketId, jdbc.queryForObject("""
                SELECT rollover_ticket_id FROM ticket_wallet_credit_lots
                WHERE credit_lot_id = ?
                """, Long.class, creditLotId));
        assertEquals(destinationMatchId, jdbc.queryForObject("""
                SELECT eligible_match_id FROM ticket_wallet_credit_lots
                WHERE credit_lot_id = ?
                """, Long.class, creditLotId));
        assertEquals(ticketClassId, jdbc.queryForObject("""
                SELECT eligible_ticket_class_id FROM ticket_wallet_credit_lots
                WHERE credit_lot_id = ?
                """, Long.class, creditLotId));
        assertEquals(0, jdbc.queryForObject("""
                SELECT available_amount FROM ticket_wallet_credit_lots
                WHERE credit_lot_id = ?
                """, BigDecimal.class, creditLotId).compareTo(new BigDecimal("1200.00")));
        assertEquals(0, jdbc.queryForObject("""
                SELECT reserved_amount FROM ticket_wallet_credit_lots
                WHERE credit_lot_id = ?
                """, BigDecimal.class, creditLotId).compareTo(BigDecimal.ZERO));
        assertTrue(jdbc.queryForObject("""
                SELECT expires_at > CURRENT_TIMESTAMP FROM ticket_wallet_credit_lots
                WHERE credit_lot_id = ?
                """, Boolean.class, creditLotId));
        assertEquals(0, jdbc.queryForObject("""
                SELECT count(*) FROM ticket_wallet_holds
                WHERE credit_lot_id = ? AND hold_status = 'RESERVED'
                """, Integer.class, creditLotId));

        assertEquals(customerId, jdbc.queryForObject(
                "SELECT customer_id FROM reservations WHERE reservation_id = ?",
                Long.class, reservationId));
        assertEquals(destinationMatchId, jdbc.queryForObject(
                "SELECT match_id FROM reservations WHERE reservation_id = ?",
                Long.class, reservationId));
        assertEquals(ticketClassId, jdbc.queryForObject("""
                SELECT class_data.ticket_class_id
                FROM reservations res
                JOIN seats seat ON seat.seat_id = res.seat_id
                JOIN seat_rows row_data ON row_data.row_id = seat.row_id
                JOIN sections section ON section.section_id = row_data.section_id
                JOIN ticket_classes class_data
                  ON class_data.ticket_class_id = section.ticket_class_id
                WHERE res.reservation_id = ?
                """, Long.class, reservationId));
    }

    private PendingCheckout createPendingCheckout(String customerToken, long matchId) throws Exception {
        return createPendingCheckout(customerToken, matchId, vvipSeatId());
    }

    private PendingCheckout createPendingCheckout(
            String customerToken, long matchId, long seatId) throws Exception {
        MvcResult reservationResult = mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "matchId", matchId, "seatId", seatId))))
                .andExpect(status().isCreated())
                .andReturn();
        long reservationId = readJson(reservationResult).path("id").asLong();
        flushIfTransactionActive();
        BigDecimal amount = jdbc.queryForObject(
                "SELECT final_price FROM reservations WHERE reservation_id = ?",
                BigDecimal.class, reservationId);
        String checkoutId = "lifecycle-checkout-" + UUID.randomUUID();
        long paymentId = jdbc.queryForObject("""
                INSERT INTO payments
                    (reservation_id, payment_reference, payment_method, payment_status,
                     amount, points_used, points_value, mpesa_amount, mpesa_phone_number,
                     merchant_request_id, checkout_request_id)
                VALUES (?, ?, 'MPESA', 'PENDING', ?, 0, 0, ?, '254712345678', ?, ?)
                RETURNING payment_id
                """, Long.class, reservationId, "PAY-" + UUID.randomUUID(),
                amount, amount, "lifecycle-merchant-" + UUID.randomUUID(), checkoutId);
        jdbc.update("UPDATE reservations SET reservation_status = 'PAYMENT_PENDING' "
                + "WHERE reservation_id = ?", reservationId);
        entityManager.clear();
        return new PendingCheckout(paymentId, checkoutId, amount);
    }

    private int reserveConcurrently(
            String customerToken, long matchId, long seatId,
            CountDownLatch ready, CountDownLatch start) throws Exception {
        ready.countDown();
        if (!start.await(10, TimeUnit.SECONDS)) {
            throw new IllegalStateException("Reservation concurrency test did not start");
        }
        return mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("matchId", matchId, "seatId", seatId))))
                .andReturn()
                .getResponse()
                .getStatus();
    }

    private void postSuccessfulCallback(PendingCheckout checkout) throws Exception {
        Map<String, Object> callback = Map.of("Body", Map.of("stkCallback", Map.of(
                "CheckoutRequestID", checkout.checkoutId(),
                "ResultCode", 0,
                "ResultDesc", "The service request is processed successfully",
                "CallbackMetadata", Map.of("Item", List.of(
                        Map.of("Name", "Amount", "Value", checkout.amount().intValueExact()),
                        Map.of("Name", "MpesaReceiptNumber", "Value", "L" + UUID.randomUUID()),
                        Map.of("Name", "PhoneNumber", "Value", 254712345678L))))));

        mockMvc.perform(post("/api/v1/payments/mpesa/callback/{token}", callbackToken)
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(callback)))
                .andExpect(status().isOk());
        reconcileSuccessful(checkout.paymentId(), checkout.checkoutId());
    }

    private void reconcileSuccessful(long paymentId, String checkoutId) {
        paymentService.processReconciliation(checkoutId, Map.of(
                "ResponseCode", "0",
                "ResultCode", "0",
                "ResultDesc", "Authenticated Daraja query confirms payment",
                "MpesaReceiptNumber", "Q" + UUID.randomUUID()));
    }

    private void setKickoffInPast(String adminToken, long matchId) throws Exception {
        OffsetDateTime eventEndedAt = OffsetDateTime.now(ZoneId.of("Africa/Nairobi")).minusDays(1);
        mockMvc.perform(put("/api/v1/admin/matches/{id}", matchId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Completed integration event",
                                "description", "Past kickoff for completion test",
                                "kickoffAt", eventEndedAt.toString(),
                                "salesOpenAt", eventEndedAt.minusDays(2).toString(),
                                "salesCloseAt", eventEndedAt.minusHours(1).toString()))))
                .andExpect(status().isOk());
        flushIfTransactionActive();
        entityManager.clear();
    }

    private record PendingCheckout(long paymentId, String checkoutId, BigDecimal amount) {}

    private void configureLoyalty(String adminToken) throws Exception {
        mockMvc.perform(put("/api/v1/admin/loyalty/settings")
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
}
