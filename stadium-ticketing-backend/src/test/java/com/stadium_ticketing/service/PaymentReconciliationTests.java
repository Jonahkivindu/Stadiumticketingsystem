package com.stadium_ticketing.service;

import com.stadium_ticketing.entity.Payment;
import com.stadium_ticketing.entity.AppUser;
import com.stadium_ticketing.entity.Reservation;
import com.stadium_ticketing.repository.*;
import com.stadium_ticketing.dto.response.AuditHistoryEntry;
import com.stadium_ticketing.dto.response.PaymentResponse;
import com.stadium_ticketing.service.AuditService;
import com.stadium_ticketing.util.QrCodeService;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

import java.util.Map;
import java.util.Optional;
import java.util.List;
import java.time.OffsetDateTime;
import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class PaymentReconciliationTests {
    @Test
    void transactionStillProcessingDoesNotIssueTicketOrFinalizePayment() {
        PaymentRepository payments = mock(PaymentRepository.class);
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        Payment payment = new Payment();
        payment.setId(15L);
        payment.setStatus("PENDING");
        when(payments.findForCallback("checkout-1")).thenReturn(Optional.of(payment));
        PaymentService service = new PaymentService(
                payments, mock(ReservationRepository.class), mock(TicketRepository.class),
                mock(MatchSeatInventoryRepository.class), mock(TicketClassRepository.class),
                mock(QrCodeService.class), jdbc,
                mock(LoyaltyService.class), mock(TicketWalletService.class), mock(AuditService.class),
                mock(MatchService.class));

        service.processReconciliation("checkout-1", Map.of(
                "ResponseCode", "0", "ResponseDescription", "Request accepted"));

        assertEquals("PENDING", payment.getStatus());
        verify(jdbc).update(anyString(), eq(15L), eq("PENDING"), anyString());
    }

    @Test
    void nonSuccessfulStatusQueryResponseCannotConfirmPayment() {
        PaymentRepository payments = mock(PaymentRepository.class);
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        Payment payment = new Payment();
        payment.setId(17L);
        payment.setStatus("PENDING");
        when(payments.findForCallback("checkout-query-error")).thenReturn(Optional.of(payment));
        ReservationRepository reservations = mock(ReservationRepository.class);
        PaymentService service = service(payments, reservations, mock(TicketRepository.class), jdbc);

        service.processReconciliation("checkout-query-error", Map.of(
                "ResponseCode", "1", "ResultCode", "0", "ResultDesc", "Query was not accepted"));

        assertEquals("PENDING", payment.getStatus());
        verifyNoInteractions(reservations);
        verify(jdbc).update(anyString(), eq(17L), eq("PENDING"), anyString());
    }

    @Test
    void confirmedFailedReconciliationKeepsFailureStateWithoutIssuingTicket() {
        PaymentRepository payments = mock(PaymentRepository.class);
        ReservationRepository reservations = mock(ReservationRepository.class);
        TicketRepository tickets = mock(TicketRepository.class);
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        Payment payment = new Payment();
        payment.setId(16L);
        payment.setStatus("PENDING");
        Reservation reservation = new Reservation();
        reservation.setId(74L);
        reservation.setStatus("EXPIRED");
        AppUser customer = new AppUser();
        customer.setId(92L);
        reservation.setCustomer(customer);
        payment.setReservation(reservation);
        when(payments.findForCallback("checkout-failed")).thenReturn(Optional.of(payment));
        when(reservations.findForUpdate(74L)).thenReturn(Optional.of(reservation));
        PaymentService service = service(payments, reservations, tickets, jdbc);

        service.processReconciliation("checkout-failed", Map.of(
                "ResponseCode", "0", "ResultCode", "1", "ResultDesc", "Transaction cancelled"));

        assertEquals("FAILED", payment.getStatus());
        assertEquals("Transaction cancelled", payment.getFailureReason());
        verify(tickets, never()).save(any());
        verify(jdbc).update(anyString(), eq(16L), eq("FAILED"), anyString());
    }

    @Test
    void reconciliationDoesNotChangeAlreadySuccessfulOrFailedPayments() {
        for (String terminalStatus : List.of("SUCCESSFUL", "FAILED")) {
            PaymentRepository payments = mock(PaymentRepository.class);
            ReservationRepository reservations = mock(ReservationRepository.class);
            Payment payment = new Payment();
            payment.setStatus(terminalStatus);
            when(payments.findForCallback("checkout-terminal")).thenReturn(Optional.of(payment));
            PaymentService service = service(payments, reservations,
                    mock(TicketRepository.class), mock(JdbcTemplate.class));

            service.processReconciliation("checkout-terminal", Map.of("ResultCode", "0"));

            assertEquals(terminalStatus, payment.getStatus());
            verifyNoInteractions(reservations);
        }
    }

    @Test
    void successfulQueryCheckoutMismatchKeepsPaymentPending() {
        PaymentRepository payments = mock(PaymentRepository.class);
        ReservationRepository reservations = mock(ReservationRepository.class);
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        Payment payment = new Payment();
        payment.setId(18L);
        payment.setStatus("PENDING");
        Reservation reservation = new Reservation();
        AppUser customer = new AppUser();
        customer.setId(95L);
        reservation.setCustomer(customer);
        payment.setReservation(reservation);
        when(payments.findForCallback("checkout-expected")).thenReturn(Optional.of(payment));
        PaymentService service = service(payments, reservations, mock(TicketRepository.class), jdbc);

        service.processReconciliation("checkout-expected", Map.of(
                "ResponseCode", "0", "ResultCode", "0",
                "CheckoutRequestID", "checkout-different"));

        assertEquals("PENDING", payment.getStatus());
        verifyNoInteractions(reservations);
        verify(jdbc).update(anyString(), eq(18L), eq("MISMATCH"), anyString());
    }

    @Test
    void successfulQueryAmountAndPhoneMismatchKeepsPaymentPending() {
        List<Map<String, Object>> mismatches = List.of(
                Map.<String, Object>of("ResponseCode", "0", "ResultCode", "0", "Amount", "499"),
                Map.<String, Object>of("ResponseCode", "0", "ResultCode", "0",
                        "PhoneNumber", "254722345678"));
        for (Map<String, Object> mismatch : mismatches) {
            PaymentRepository payments = mock(PaymentRepository.class);
            ReservationRepository reservations = mock(ReservationRepository.class);
            JdbcTemplate jdbc = mock(JdbcTemplate.class);
            Payment payment = new Payment();
            payment.setId(19L);
            payment.setStatus("PENDING");
            payment.setMpesaAmount(new BigDecimal("500.00"));
            payment.setMpesaPhoneNumber("254712345678");
            Reservation reservation = new Reservation();
            AppUser customer = new AppUser();
            customer.setId(96L);
            reservation.setCustomer(customer);
            payment.setReservation(reservation);
            when(payments.findForCallback("checkout-19")).thenReturn(Optional.of(payment));
            PaymentService service = service(payments, reservations, mock(TicketRepository.class), jdbc);

            service.processReconciliation("checkout-19", mismatch);

            assertEquals("PENDING", payment.getStatus());
            verifyNoInteractions(reservations);
            verify(jdbc).update(anyString(), eq(19L), eq("MISMATCH"), anyString());
        }
    }

    @Test
    void successfulQueryReceiptMismatchKeepsPaymentPending() {
        PaymentRepository payments = mock(PaymentRepository.class);
        ReservationRepository reservations = mock(ReservationRepository.class);
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        Payment payment = new Payment();
        payment.setId(20L);
        payment.setStatus("PENDING");
        payment.setMpesaReceiptNumber("RECEIPT-EXPECTED");
        Reservation reservation = new Reservation();
        AppUser customer = new AppUser();
        customer.setId(97L);
        reservation.setCustomer(customer);
        payment.setReservation(reservation);
        when(payments.findForCallback("checkout-20")).thenReturn(Optional.of(payment));
        PaymentService service = service(payments, reservations, mock(TicketRepository.class), jdbc);

        service.processReconciliation("checkout-20", Map.of(
                "ResponseCode", "0", "ResultCode", "0",
                "MpesaReceiptNumber", "RECEIPT-DIFFERENT"));

        assertEquals("PENDING", payment.getStatus());
        verifyNoInteractions(reservations);
        verify(jdbc).update(anyString(), eq(20L), eq("MISMATCH"), anyString());
    }

    @Test
    void unknownStkOutcomeKeepsReservationWalletAndLoyaltyHolds() {
        PaymentRepository payments = mock(PaymentRepository.class);
        ReservationRepository reservations = mock(ReservationRepository.class);
        TicketWalletService wallet = mock(TicketWalletService.class);
        LoyaltyService loyalty = mock(LoyaltyService.class);
        AuditService audit = mock(AuditService.class);
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        Payment payment = new Payment();
        payment.setId(48L);
        payment.setStatus("PENDING");
        Reservation reservation = new Reservation();
        reservation.setId(81L);
        AppUser customer = new AppUser();
        customer.setId(93L);
        reservation.setCustomer(customer);
        payment.setReservation(reservation);
        when(payments.findForUpdateById(48L)).thenReturn(Optional.of(payment));
        PaymentService service = new PaymentService(
                payments, reservations, mock(TicketRepository.class),
                mock(MatchSeatInventoryRepository.class), mock(TicketClassRepository.class),
                mock(QrCodeService.class), jdbc,
                loyalty, wallet, audit, mock(MatchService.class));

        PaymentResponse result = service.recordUnknownStkOutcome(48L, "Provider outcome is uncertain");

        assertEquals("PENDING", result.status());
        verifyNoInteractions(reservations, loyalty, wallet);
    }

    @Test
    void malformedCallbackIsRejectedBeforePaymentLookup() {
        PaymentRepository payments = mock(PaymentRepository.class);
        PaymentService service = service(payments, mock(ReservationRepository.class),
                mock(TicketRepository.class), mock(JdbcTemplate.class));

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> service.processCallback(new ObjectMapper().createObjectNode()));

        assertEquals(400, exception.getStatusCode().value());
        verifyNoInteractions(payments);
    }

    @Test
    void callbackWithUnknownCheckoutReferenceIsNotApplied() throws Exception {
        PaymentRepository payments = mock(PaymentRepository.class);
        when(payments.findForCallback("unknown-checkout")).thenReturn(Optional.empty());
        PaymentService service = service(payments, mock(ReservationRepository.class),
                mock(TicketRepository.class), mock(JdbcTemplate.class));
        var callback = new ObjectMapper().readTree("""
                {"Body":{"stkCallback":{
                  "CheckoutRequestID":"unknown-checkout",
                  "ResultCode":1,
                  "ResultDesc":"Failed"
                }}}
                """);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> service.processCallback(callback));

        assertEquals(404, exception.getStatusCode().value());
        verify(payments).findForCallback("unknown-checkout");
    }

    @Test
    void duplicateSuccessfulCallbackDoesNotLookUpReservationOrIssueAnotherTicket() throws Exception {
        PaymentRepository payments = mock(PaymentRepository.class);
        Payment payment = new Payment();
        payment.setStatus("SUCCESSFUL");
        when(payments.findForCallback("checkout-1")).thenReturn(Optional.of(payment));
        ReservationRepository reservations = mock(ReservationRepository.class);
        TicketRepository tickets = mock(TicketRepository.class);
        PaymentService service = service(payments, reservations, tickets, mock(JdbcTemplate.class));
        var callback = new ObjectMapper().readTree("""
                {"Body":{"stkCallback":{
                  "CheckoutRequestID":"checkout-1",
                  "ResultCode":0,
                  "CallbackMetadata":{"Item":[
                    {"Name":"Amount","Value":100},
                    {"Name":"MpesaReceiptNumber","Value":"Q123456"},
                    {"Name":"PhoneNumber","Value":254712345678}
                  ]}
                }}}
                """);

        service.processCallback(callback);

        verify(reservations, never()).findForUpdate(anyLong());
        verify(tickets, never()).save(any());
    }

    @Test
    void callbackCannotConfirmPaymentOrFailItWithoutAuthenticatedReconciliation() throws Exception {
        PaymentRepository payments = mock(PaymentRepository.class);
        ReservationRepository reservations = mock(ReservationRepository.class);
        TicketRepository tickets = mock(TicketRepository.class);
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        Payment payment = new Payment();
        payment.setId(61L);
        payment.setStatus("PENDING");
        payment.setMpesaAmount(new BigDecimal("100.00"));
        payment.setMpesaPhoneNumber("254712345678");
        Reservation reservation = new Reservation();
        reservation.setId(82L);
        reservation.setStatus("PAYMENT_PENDING");
        AppUser customer = new AppUser();
        customer.setId(94L);
        reservation.setCustomer(customer);
        payment.setReservation(reservation);
        when(payments.findForCallback("checkout-phone-mismatch")).thenReturn(Optional.of(payment));
        when(reservations.findForUpdate(82L)).thenReturn(Optional.of(reservation));
        PaymentService service = service(payments, reservations, tickets, jdbc);
        var callback = new ObjectMapper().readTree("""
                {"Body":{"stkCallback":{
                  "CheckoutRequestID":"checkout-phone-mismatch",
                  "ResultCode":0,
                  "ResultDesc":"Callback claims successful payment",
                  "CallbackMetadata":{"Item":[
                    {"Name":"Amount","Value":100},
                    {"Name":"MpesaReceiptNumber","Value":"Q654321"},
                    {"Name":"PhoneNumber","Value":254722345678}
                  ]}
                }}}
                """);

        service.processCallback(callback);

        assertEquals("PENDING", payment.getStatus());
        assertEquals("PAYMENT_PENDING", reservation.getStatus());
        org.junit.jupiter.api.Assertions.assertNotNull(payment.getCallbackReceivedAt());
        verify(tickets, never()).save(any());
        verify(reservations, never()).findForUpdate(anyLong());
        verify(jdbc).update(anyString(), eq(61L), eq("PENDING"), anyString());
    }

    @Test
    void lateSuccessfulReconciliationRequiresManualRefundReviewAndDoesNotIssueTicket() {
        PaymentRepository payments = mock(PaymentRepository.class);
        ReservationRepository reservations = mock(ReservationRepository.class);
        TicketRepository tickets = mock(TicketRepository.class);
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        Payment payment = new Payment();
        payment.setId(42L);
        payment.setStatus("PENDING");
        Reservation reservation = new Reservation();
        reservation.setId(73L);
        reservation.setStatus("EXPIRED");
        reservation.setExpiresAt(OffsetDateTime.now().minusMinutes(1));
        AppUser customer = new AppUser();
        customer.setId(91L);
        reservation.setCustomer(customer);
        payment.setReservation(reservation);
        when(payments.findForCallback("checkout-late")).thenReturn(Optional.of(payment));
        when(reservations.findForUpdate(73L)).thenReturn(Optional.of(reservation));
        PaymentService service = service(payments, reservations, tickets, jdbc);

        service.processReconciliation("checkout-late", Map.of(
                "ResponseCode", "0", "ResultCode", "0", "ResultDesc", "Payment completed",
                "MpesaReceiptNumber", "Q123456"));

        assertEquals("SUCCESSFUL", payment.getStatus());
        verify(tickets, never()).save(any());
        verify(jdbc).update(anyString(), eq(42L), eq("PENDING"), anyString());
    }

    @Test
    void blankCheckoutIdCannotBeReconciled() {
        PaymentRepository payments = mock(PaymentRepository.class);
        PaymentService service = service(payments, mock(ReservationRepository.class),
                mock(TicketRepository.class), mock(JdbcTemplate.class));

        assertThrows(IllegalArgumentException.class, () -> service.processReconciliation("  ", Map.of()));

        verifyNoInteractions(payments);
    }

    @Test
    void unresolvedPaymentQueueIncludesProviderReferencesAndAuditHistory() {
        PaymentRepository payments = mock(PaymentRepository.class);
        AuditService audit = mock(AuditService.class);
        Payment payment = new Payment();
        payment.setId(88L);
        payment.setReference("PAY-UNRESOLVED");
        payment.setStatus("PENDING");
        payment.setCheckoutRequestId(" ");
        payment.setMerchantRequestId("merchant-88");
        when(payments.findPendingWithoutQueryableCheckoutId(PageRequest.of(0, 100)))
                .thenReturn(List.of(payment));
        when(audit.history("PAYMENT", 88L)).thenReturn(List.of(
                new AuditHistoryEntry(1L, "PAYMENT_OUTCOME_UNKNOWN", null,
                        "Manual review required", OffsetDateTime.now())));
        PaymentService service = new PaymentService(
                payments, mock(ReservationRepository.class), mock(TicketRepository.class),
                mock(MatchSeatInventoryRepository.class), mock(TicketClassRepository.class),
                mock(QrCodeService.class), mock(JdbcTemplate.class),
                mock(LoyaltyService.class), mock(TicketWalletService.class), audit, mock(MatchService.class));

        var unresolved = service.unresolvedPayments();

        assertEquals(1, unresolved.size());
        assertEquals("merchant-88", unresolved.get(0).merchantRequestId());
        assertEquals(" ", unresolved.get(0).checkoutRequestId());
        assertEquals("PAYMENT_OUTCOME_UNKNOWN", unresolved.get(0).history().get(0).action());
    }

    private PaymentService service(PaymentRepository payments, ReservationRepository reservations,
                                   TicketRepository tickets, JdbcTemplate jdbc) {
        return new PaymentService(
                payments, reservations, tickets, mock(MatchSeatInventoryRepository.class),
                mock(TicketClassRepository.class), mock(QrCodeService.class), jdbc, mock(LoyaltyService.class),
                mock(TicketWalletService.class), mock(AuditService.class), mock(MatchService.class));
    }
}
