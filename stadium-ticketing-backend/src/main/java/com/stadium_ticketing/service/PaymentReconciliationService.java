package com.stadium_ticketing.service;

import com.stadium_ticketing.dto.response.PaymentResponse;
import com.stadium_ticketing.security.SecurityUser;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

@Service
public class PaymentReconciliationService {
    private final PaymentService payments;
    private final MpesaDarajaService daraja;

    public PaymentReconciliationService(PaymentService payments, MpesaDarajaService daraja) {
        this.payments = payments;
        this.daraja = daraja;
    }

    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    public PaymentResponse reconcile(SecurityUser actor, Long paymentId) {
        PaymentService.ManualReconciliationPreparation preparation =
                payments.prepareManualReconciliation(actor, paymentId);
        Map<String, Object> result = daraja.query(preparation.checkoutRequestId());
        if (result == null) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "MPESA_EMPTY_QUERY_RESPONSE");
        }
        return payments.completeManualReconciliation(actor, preparation, result);
    }
}
