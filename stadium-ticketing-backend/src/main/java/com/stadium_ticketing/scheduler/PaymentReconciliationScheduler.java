package com.stadium_ticketing.scheduler;

import com.stadium_ticketing.entity.Payment;
import com.stadium_ticketing.repository.PaymentRepository;
import com.stadium_ticketing.service.MpesaDarajaService;
import com.stadium_ticketing.service.PaymentService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.Map;

@Component
public class PaymentReconciliationScheduler {
    private static final Logger log = LoggerFactory.getLogger(PaymentReconciliationScheduler.class);

    private final PaymentRepository payments;
    private final MpesaDarajaService daraja;
    private final PaymentService paymentService;
    private final long intervalMinutes;

    public PaymentReconciliationScheduler(PaymentRepository payments,
                                          MpesaDarajaService daraja,
                                          PaymentService paymentService,
                                          @Value("${mpesa.reconciliation-retry-minutes:2}") long intervalMinutes) {
        this.payments = payments;
        this.daraja = daraja;
        this.paymentService = paymentService;
        this.intervalMinutes = intervalMinutes;
    }

    @Scheduled(fixedDelayString = "${mpesa.reconciliation-delay-ms:60000}")
    public void reconcilePendingPayments() {
        OffsetDateTime now = OffsetDateTime.now();
        for (Payment payment : payments.findPendingForReconciliation(
                now.minusMinutes(2), now.minusMinutes(intervalMinutes), PageRequest.of(0, 20))) {
            String checkoutRequestId = payment.getCheckoutRequestId();
            if (checkoutRequestId == null || checkoutRequestId.isBlank()) {
                log.warn("M-Pesa reconciliation skipped for payment {} because its checkout ID is missing",
                        payment.getId());
                continue;
            }
            try {
                if (payments.markReconciliationAttempt(
                        payment.getId(), now, now.minusMinutes(2), now.minusMinutes(intervalMinutes)) == 0) {
                    continue;
                }
                Map<String, Object> result = daraja.query(checkoutRequestId);
                paymentService.processReconciliation(checkoutRequestId,
                        result == null ? Map.of() : result);
            } catch (RestClientException | IllegalStateException | IllegalArgumentException
                     | ResponseStatusException exception) {
                log.warn("M-Pesa reconciliation failed for payment {} ({})",
                        payment.getId(), exception.getClass().getSimpleName());
            }
        }
    }
}
