package com.stadium_ticketing.scheduler;

import com.stadium_ticketing.entity.Payment;
import com.stadium_ticketing.repository.PaymentRepository;
import com.stadium_ticketing.service.MpesaDarajaService;
import com.stadium_ticketing.service.PaymentService;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

import java.lang.reflect.Method;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class PaymentReconciliationSchedulerTests {
    @Test
    void processesMoreThanTwentyEligiblePaymentsWithoutStarvingNeverAttemptedPayments() {
        PaymentRepository payments = mock(PaymentRepository.class);
        MpesaDarajaService daraja = mock(MpesaDarajaService.class);
        PaymentService paymentService = mock(PaymentService.class);
        List<Payment> initialBatch = new ArrayList<>();
        for (long id = 1; id <= 5; id++) {
            Payment payment = pendingPayment(id, "checkout-" + id);
            initialBatch.add(payment);
        }
        for (long id = 6; id <= 20; id++) {
            Payment payment = pendingPayment(id, "checkout-" + id);
            payment.setLastReconciliationAttemptAt(OffsetDateTime.now().minusMinutes(30));
            initialBatch.add(payment);
        }
        List<Payment> remainingPreviouslyAttempted = new ArrayList<>();
        for (long id = 21; id <= 25; id++) {
            Payment payment = pendingPayment(id, "checkout-" + id);
            payment.setLastReconciliationAttemptAt(OffsetDateTime.now().minusMinutes(10));
            remainingPreviouslyAttempted.add(payment);
        }
        when(payments.findPendingForReconciliation(any(), any(), any(PageRequest.class)))
                .thenReturn(initialBatch, remainingPreviouslyAttempted);
        when(payments.markReconciliationAttempt(any(), any(), any(), any())).thenReturn(1);
        when(daraja.query(any())).thenReturn(Map.of("ResultCode", "1"));
        PaymentReconciliationScheduler scheduler =
                new PaymentReconciliationScheduler(payments, daraja, paymentService, 2);

        scheduler.reconcilePendingPayments();
        scheduler.reconcilePendingPayments();

        verify(payments, times(2)).findPendingForReconciliation(
                any(), any(), eq(PageRequest.of(0, 20)));
        verify(paymentService, times(25)).processReconciliation(
                any(), eq(Map.of("ResultCode", "1")));
        for (long id = 1; id <= 25; id++) {
            verify(daraja).query("checkout-" + id);
        }
    }

    @Test
    void reconciliationSelectionPrioritizesNeverAttemptedAndLeastRecentlyAttemptedPayments()
            throws ReflectiveOperationException {
        Method selectionMethod = PaymentRepository.class.getMethod(
                "findPendingForReconciliation", OffsetDateTime.class, OffsetDateTime.class, Pageable.class);
        String query = selectionMethod.getAnnotation(Query.class).value()
                .replaceAll("\\s+", " ").toLowerCase();
        String neverAttemptedPriority =
                "case when p.lastreconciliationattemptat is null then 0 else 1 end";
        String lastAttemptOrder = "p.lastreconciliationattemptat asc, p.createdat asc, p.id asc";

        assertTrue(query.contains("p.status = 'pending'"));
        assertTrue(query.contains("p.lastreconciliationattemptat is null"));
        assertTrue(query.contains("p.lastreconciliationattemptat <= :retrybefore"));
        assertTrue(query.indexOf(neverAttemptedPriority) < query.indexOf(lastAttemptOrder));
        assertTrue(query.contains("order by " + neverAttemptedPriority + ", " + lastAttemptOrder));

        Method claimMethod = PaymentRepository.class.getMethod(
                "markReconciliationAttempt", Long.class, OffsetDateTime.class,
                OffsetDateTime.class, OffsetDateTime.class);
        String claimQuery = claimMethod.getAnnotation(Query.class).value()
                .replaceAll("\\s+", " ").toLowerCase();
        assertNotNull(claimMethod.getAnnotation(Modifying.class));
        assertNotNull(claimMethod.getAnnotation(Transactional.class));
        assertTrue(claimQuery.contains("where p.id = :paymentid and p.status = 'pending'"));
        assertTrue(claimQuery.contains("p.createdat <= :olderthan"));
        assertTrue(claimQuery.contains("p.lastreconciliationattemptat <= :retrybefore"));
    }

    @Test
    void concurrentWorkersCannotQueryTheSamePaymentAfterAnotherWorkerClaimsIt() throws Exception {
        PaymentRepository payments = mock(PaymentRepository.class);
        MpesaDarajaService daraja = mock(MpesaDarajaService.class);
        PaymentService paymentService = mock(PaymentService.class);
        Payment candidate = pendingPayment(42L, "checkout-shared");
        AtomicBoolean claimed = new AtomicBoolean();
        when(payments.findPendingForReconciliation(any(), any(), any(PageRequest.class)))
                .thenReturn(List.of(candidate));
        when(payments.markReconciliationAttempt(any(), any(), any(), any()))
                .thenAnswer(invocation -> claimed.compareAndSet(false, true) ? 1 : 0);
        when(daraja.query("checkout-shared")).thenReturn(Map.of("ResultCode", "1"));
        PaymentReconciliationScheduler scheduler =
                new PaymentReconciliationScheduler(payments, daraja, paymentService, 2);
        ExecutorService workers = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        try {
            Future<?> first = workers.submit(() -> {
                ready.countDown();
                if (!start.await(5, TimeUnit.SECONDS)) {
                    throw new IllegalStateException("Concurrent reconciliation start timed out");
                }
                scheduler.reconcilePendingPayments();
                return null;
            });
            Future<?> second = workers.submit(() -> {
                ready.countDown();
                if (!start.await(5, TimeUnit.SECONDS)) {
                    throw new IllegalStateException("Concurrent reconciliation start timed out");
                }
                scheduler.reconcilePendingPayments();
                return null;
            });
            assertTrue(ready.await(5, TimeUnit.SECONDS));
            start.countDown();
            first.get(5, TimeUnit.SECONDS);
            second.get(5, TimeUnit.SECONDS);
        } finally {
            workers.shutdownNow();
        }

        verify(payments, times(2)).markReconciliationAttempt(any(), any(), any(), any());
        verify(daraja, times(1)).query("checkout-shared");
        verify(paymentService, times(1)).processReconciliation(
                eq("checkout-shared"), eq(Map.of("ResultCode", "1")));
    }

    @Test
    void malformedCheckoutDoesNotStopRemainingReconciliationBatch() {
        PaymentRepository payments = mock(PaymentRepository.class);
        MpesaDarajaService daraja = mock(MpesaDarajaService.class);
        PaymentService paymentService = mock(PaymentService.class);
        Payment missingCheckout = pendingPayment(1L, "   ");
        Payment malformedCheckout = pendingPayment(2L, "malformed");
        Payment validCheckout = pendingPayment(3L, "checkout-valid");
        when(payments.findPendingForReconciliation(any(), any(), any(PageRequest.class)))
                .thenReturn(List.of(missingCheckout, malformedCheckout, validCheckout));
        when(payments.markReconciliationAttempt(any(), any(), any(), any())).thenReturn(1);
        when(daraja.query("malformed")).thenThrow(new IllegalArgumentException("invalid checkout ID"));
        when(daraja.query("checkout-valid")).thenReturn(Map.of("ResultCode", "1"));

        PaymentReconciliationScheduler scheduler =
                new PaymentReconciliationScheduler(payments, daraja, paymentService, 2);

        scheduler.reconcilePendingPayments();

        verify(daraja, never()).query("   ");
        verify(daraja).query("checkout-valid");
        verify(paymentService).processReconciliation("checkout-valid", Map.of("ResultCode", "1"));
        verify(payments, never()).markReconciliationAttempt(eq(1L), any(), any(), any());
    }

    private Payment pendingPayment(Long id, String checkoutId) {
        Payment payment = new Payment();
        payment.setId(id);
        payment.setStatus("PENDING");
        payment.setCheckoutRequestId(checkoutId);
        return payment;
    }
}
