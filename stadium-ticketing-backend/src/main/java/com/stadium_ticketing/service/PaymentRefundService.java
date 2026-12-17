package com.stadium_ticketing.service;

import com.stadium_ticketing.dto.request.RefundManualResolutionRequest;
import com.stadium_ticketing.dto.response.AuditHistoryEntry;
import com.stadium_ticketing.dto.response.PaymentRefundResponse;
import com.stadium_ticketing.dto.response.RefundReviewResponse;
import com.stadium_ticketing.entity.Payment;
import com.stadium_ticketing.entity.PaymentRefund;
import com.stadium_ticketing.entity.Ticket;
import com.stadium_ticketing.repository.PaymentRefundRepository;
import com.stadium_ticketing.repository.PaymentRepository;
import com.stadium_ticketing.repository.TicketRepository;
import com.stadium_ticketing.security.SecurityUser;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.JsonNode;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

@Service
public class PaymentRefundService {
    private final PaymentRefundRepository refunds;
    private final PaymentRepository payments;
    private final TicketRepository tickets;
    private final MpesaDarajaService daraja;
    private final LoyaltyService loyalty;
    private final TicketWalletService wallet;
    private final AuditService audit;
    private final TransactionTemplate transactions;
    private final TransactionTemplate requiredTransactions;

    public PaymentRefundService(PaymentRefundRepository refunds, PaymentRepository payments,
                                TicketRepository tickets, MpesaDarajaService daraja,
                                LoyaltyService loyalty, TicketWalletService wallet, AuditService audit,
                                PlatformTransactionManager transactionManager) {
        this.refunds = refunds;
        this.payments = payments;
        this.tickets = tickets;
        this.daraja = daraja;
        this.loyalty = loyalty;
        this.wallet = wallet;
        this.audit = audit;
        this.transactions = new TransactionTemplate(transactionManager);
        this.transactions.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.requiredTransactions = new TransactionTemplate(transactionManager);
    }

    @Transactional
    @PreAuthorize("hasRole('CUSTOMER')")
    public PaymentRefundResponse request(SecurityUser principal, Long paymentId, String reason) {
        return createRequest(principal, paymentId, reason, null, true);
    }

    @Transactional
    @PreAuthorize("hasAnyRole('CUSTOMER_SUPPORT', 'SUPER_ADMIN')")
    public PaymentRefundResponse requestForCustomer(
            SecurityUser actor, Long customerId, Long paymentId, String reason) {
        return createRequest(actor, paymentId, reason, customerId, false);
    }

    private PaymentRefundResponse createRequest(SecurityUser principal, Long paymentId, String reason,
                                                Long expectedCustomerId, boolean requireSelf) {
        Payment payment = payments.findForUpdateById(paymentId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "PAYMENT_NOT_FOUND"));
        Long customerId = payment.getReservation().getCustomer().getId();
        if (requireSelf && !customerId.equals(principal.user().getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "NOT_AUTHORIZED");
        }
        if (expectedCustomerId != null && !expectedCustomerId.equals(customerId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "PAYMENT_NOT_FOUND");
        }
        if (!"SUCCESSFUL".equals(payment.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "PAYMENT_NOT_REFUNDABLE");
        }
        if (refunds.findByPaymentId(paymentId).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "REFUND_ALREADY_REQUESTED");
        }

        Ticket ticket = tickets.findByPaymentId(paymentId)
                .map(found -> tickets.findForUpdateById(found.getId()).orElseThrow(() ->
                        new ResponseStatusException(HttpStatus.NOT_FOUND, "TICKET_NOT_FOUND")))
                .orElse(null);
        if (ticket != null && !"VALID".equals(ticket.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "TICKET_NOT_REFUNDABLE");
        }
        BigDecimal amount = payment.getMpesaAmount();
        BigDecimal walletAmount = payment.getWalletAmount() == null
                ? BigDecimal.ZERO : payment.getWalletAmount();
        Long pointsToReturn = payment.getPointsUsed() == null ? 0L : payment.getPointsUsed();
        if (amount.signum() == 0 && walletAmount.signum() == 0 && pointsToReturn == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "PAYMENT_HAS_NO_REFUNDABLE_VALUE");
        }

        PaymentRefund refund = new PaymentRefund();
        refund.setPayment(payment);
        refund.setTicket(ticket);
        refund.setRequestedBy(principal.user());
        refund.setReason(reason);
        refund.setAmount(amount);
        refund.setWalletAmountToReturn(walletAmount);
        refund.setPointsToReturn(pointsToReturn);
        if (ticket != null) {
            ticket.setStatus("REFUND_PENDING");
        }
        PaymentRefund saved = refunds.save(refund);
        audit.record(principal.user().getId(), "REFUND_REQUESTED", "PAYMENT_REFUND", saved.getId(),
                "Full ticket payment refund request submitted for review", null);
        return PaymentRefundResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public List<PaymentRefundResponse> mine(SecurityUser principal) {
        return refunds.findByPaymentReservationCustomerIdOrderByRequestedAtDesc(principal.user().getId())
                .stream().map(PaymentRefundResponse::from).toList();
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAnyRole('CUSTOMER_SUPPORT', 'SUPER_ADMIN')")
    public List<PaymentRefundResponse> forCustomer(Long customerId) {
        return refunds.findByPaymentReservationCustomerIdOrderByRequestedAtDesc(customerId)
                .stream().map(PaymentRefundResponse::from).toList();
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    public List<PaymentRefundResponse> all() {
        return refunds.findAllByOrderByRequestedAtDesc()
                .stream().map(PaymentRefundResponse::from).toList();
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    public RefundReviewResponse reviewDetails(Long refundId) {
        PaymentRefund refund = refunds.findById(refundId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "REFUND_NOT_FOUND"));
        List<AuditHistoryEntry> history = audit.history("PAYMENT_REFUND", refundId);
        return reviewResponse(refund, history);
    }

    @Transactional
    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    public RefundReviewResponse recordManualResolution(
            SecurityUser principal, Long refundId, RefundManualResolutionRequest request) {
        PaymentRefund refund = refunds.findForUpdate(refundId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "REFUND_NOT_FOUND"));
        if (!"PROCESSING".equals(refund.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "REFUND_NOT_AWAITING_RECONCILIATION");
        }

        OffsetDateTime reviewedAt = OffsetDateTime.now();
        refund.setReviewedBy(principal.user());
        refund.setReviewedAt(reviewedAt);
        refund.setReviewNote(request.note().trim());
        String evidence = request.evidenceReference().trim();

        switch (request.resolution()) {
            case CONFIRMED_COMPLETED -> {
                String transactionId = request.providerTransactionId() == null
                        ? "" : request.providerTransactionId().trim();
                if (transactionId.isBlank()) {
                    throw new ResponseStatusException(
                            HttpStatus.UNPROCESSABLE_ENTITY, "PROVIDER_TRANSACTION_ID_REQUIRED");
                }
                if (refunds.existsByProviderTransactionId(transactionId)
                        && !transactionId.equals(refund.getProviderTransactionId())) {
                    throw new ResponseStatusException(
                            HttpStatus.CONFLICT, "PROVIDER_TRANSACTION_ALREADY_RECORDED");
                }
                refund.setProviderTransactionId(transactionId);
                complete(refund);
            }
            case CONFIRMED_FAILED -> fail(refund, request.note().trim());
            case UNRESOLVED -> {
                audit.record(principal.user().getId(), "REFUND_MANUAL_REVIEW", "PAYMENT_REFUND",
                        refund.getId(), "Refund remains unresolved; evidence reference: " + evidence
                                + "; review note: " + request.note().trim(), null);
            }
        }

        if (request.resolution() != RefundManualResolutionRequest.Resolution.UNRESOLVED) {
            audit.record(principal.user().getId(), "REFUND_MANUAL_RESOLUTION", "PAYMENT_REFUND",
                    refund.getId(), request.resolution() + "; evidence reference: " + evidence
                            + "; review note: " + request.note().trim(), null);
        }
        return reviewResponse(refund, audit.history("PAYMENT_REFUND", refundId));
    }

    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    public PaymentRefundResponse approve(SecurityUser principal, Long refundId) {
        PaymentRefund candidate = refunds.findById(refundId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "REFUND_NOT_FOUND"));
        TransactionTemplate approvalTransaction = candidate.getAmount().signum() == 0
                ? requiredTransactions : transactions;
        ApprovalStart start = approvalTransaction.execute(status -> beginApproval(principal, refundId));
        if (start == null) {
            throw new IllegalStateException("Refund approval transaction returned no result");
        }
        if (start.completedResponse() != null) {
            return start.completedResponse();
        }

        Map<String, Object> response;
        try {
            response = daraja.reverse(start.receipt(), start.amount(), start.paymentReference());
        } catch (RestClientException exception) {
            return recordUnknownReversalOutcome(start.refundId(),
                    "Daraja reversal request outcome is unknown; manual reconciliation is required");
        } catch (IllegalStateException exception) {
            return recordReversalFailure(start.refundId(), "Daraja reversal configuration is incomplete");
        }
        if (response == null) {
            return recordUnknownReversalOutcome(start.refundId(),
                    "Daraja returned no reversal response; manual reconciliation is required");
        }

        String responseCode = text(response.get("ResponseCode"));
        if (responseCode.isBlank()) {
            return recordUnknownReversalOutcome(start.refundId(),
                    "Daraja response could not confirm reversal acceptance; manual reconciliation is required");
        }
        if (!"0".equals(responseCode)) {
            String reason = text(response.get("ResponseDescription"));
            return recordReversalFailure(start.refundId(),
                    reason.isBlank() ? "Daraja rejected the reversal request" : reason);
        }
        return recordReversalAccepted(start.refundId(), principal, response);
    }

    @Transactional
    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    public PaymentRefundResponse reject(SecurityUser principal, Long refundId, String reason) {
        PaymentRefund refund = refunds.findForUpdate(refundId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "REFUND_NOT_FOUND"));
        if (!List.of("REQUESTED", "FAILED").contains(refund.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "REFUND_NOT_REVIEWABLE");
        }
        refund.setStatus("REJECTED");
        refund.setReviewedBy(principal.user());
        refund.setReviewedAt(OffsetDateTime.now());
        refund.setReviewNote(reason);
        releaseTicket(refund);
        audit.record(principal.user().getId(), "REFUND_REJECTED", "PAYMENT_REFUND", refund.getId(),
                "Refund rejected: " + reason, null);
        return PaymentRefundResponse.from(refund);
    }

    @Transactional
    public void processReversalCallback(JsonNode callback) {
        JsonNode result = validReversalResult(callback, true);
        String conversationId = result.path("ConversationID").asText("");
        String originatorId = result.path("OriginatorConversationID").asText("");
        PaymentRefund refund = findCallbackRefund(conversationId, originatorId);
        applyReversalCallback(refund);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean processReversalCallbackIfAvailable(JsonNode callback) {
        JsonNode result = validReversalResult(callback, true);
        PaymentRefund refund = findCallbackRefundIfAvailable(
                result.path("ConversationID").asText(""),
                result.path("OriginatorConversationID").asText(""));
        if (refund == null) {
            return false;
        }
        applyReversalCallback(refund);
        return true;
    }

    public void validateReversalCallback(JsonNode callback) {
        validReversalResult(callback, true);
    }

    private void applyReversalCallback(PaymentRefund refund) {
        if (!"PROCESSING".equals(refund.getStatus())) {
            return;
        }
        String verificationRequired =
                "Daraja reversal callback received; independent finance verification required";
        if (!verificationRequired.equals(refund.getFailureReason())) {
            refund.setFailureReason(verificationRequired);
            audit.record(null, "REFUND_CALLBACK_RECEIVED", "PAYMENT_REFUND", refund.getId(),
                    verificationRequired, null);
        }
    }

    @Transactional
    public void processReversalTimeout(JsonNode callback) {
        JsonNode result = validReversalResult(callback, false);
        String conversationId = result.path("ConversationID").asText("");
        String originatorId = result.path("OriginatorConversationID").asText("");
        PaymentRefund refund = findCallbackRefund(conversationId, originatorId);
        applyReversalTimeout(refund);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean processReversalTimeoutIfAvailable(JsonNode callback) {
        JsonNode result = validReversalResult(callback, false);
        PaymentRefund refund = findCallbackRefundIfAvailable(
                result.path("ConversationID").asText(""),
                result.path("OriginatorConversationID").asText(""));
        if (refund == null) {
            return false;
        }
        applyReversalTimeout(refund);
        return true;
    }

    public void validateReversalTimeout(JsonNode callback) {
        validReversalResult(callback, false);
    }

    private void applyReversalTimeout(PaymentRefund refund) {
        String timeoutReason =
                "Daraja reversal callback timed out; refund remains locked pending manual reconciliation";
        if ("PROCESSING".equals(refund.getStatus())
                && !timeoutReason.equals(refund.getFailureReason())) {
            refund.setFailureReason(timeoutReason);
            audit.record(null, "REFUND_TIMEOUT", "PAYMENT_REFUND", refund.getId(),
                    "Daraja reversal timed out; no automatic retry was made", null);
        }
    }

    private PaymentRefund findCallbackRefund(String conversationId, String originatorId) {
        PaymentRefund refund = findCallbackRefundIfAvailable(conversationId, originatorId);
        if (refund == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "REFUND_NOT_FOUND");
        }
        return refund;
    }

    private PaymentRefund findCallbackRefundIfAvailable(String conversationId, String originatorId) {
        String normalizedConversationId = conversationId.isBlank() ? null : conversationId;
        String normalizedOriginatorId = originatorId.isBlank() ? null : originatorId;
        List<PaymentRefund> matches;
        if (normalizedConversationId != null && normalizedOriginatorId != null) {
            matches = refunds.findForExactCallback(normalizedConversationId, normalizedOriginatorId);
        } else {
            String callbackId = normalizedConversationId == null
                    ? normalizedOriginatorId : normalizedConversationId;
            matches = callbackId == null ? List.of() : refunds.findForCallback(callbackId);
        }
        if (matches.isEmpty()) {
            return null;
        }
        if (matches.size() != 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "AMBIGUOUS_REFUND_CALLBACK");
        }
        return matches.get(0);
    }

    private ApprovalStart beginApproval(SecurityUser principal, Long refundId) {
        PaymentRefund refund = refunds.findForUpdate(refundId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "REFUND_NOT_FOUND"));
        if (!List.of("REQUESTED", "FAILED").contains(refund.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "REFUND_NOT_REVIEWABLE");
        }
        String receipt = refund.getPayment().getMpesaReceiptNumber();
        int amount;
        if (refund.getAmount().signum() == 0) {
            amount = 0;
        } else {
            if (receipt == null || receipt.isBlank()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "MPESA_RECEIPT_REQUIRED_FOR_REFUND");
            }
            try {
                amount = refund.getAmount().intValueExact();
            } catch (ArithmeticException exception) {
                throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                        "MPESA_REFUND_AMOUNT_MUST_BE_WHOLE_KES");
            }
        }

        refund.setReviewedBy(principal.user());
        refund.setReviewedAt(OffsetDateTime.now());
        refund.setReviewNote("Approved by finance");
        refund.setFailureReason(null);
        refund.setStatus("PROCESSING");
        if (refund.getTicket() != null) {
            refund.getTicket().setStatus("REFUND_PENDING");
        }
        if (amount == 0) {
            complete(refund);
            return new ApprovalStart(PaymentRefundResponse.from(refund), null, null, 0, null);
        }

        refunds.saveAndFlush(refund);
        audit.record(principal.user().getId(), "REFUND_APPROVAL_STARTED", "PAYMENT_REFUND", refund.getId(),
                "Refund approval persisted before requesting Daraja reversal", null);
        return new ApprovalStart(null, refund.getId(), receipt, amount, refund.getPayment().getReference());
    }

    private PaymentRefundResponse recordUnknownReversalOutcome(Long refundId, String reason) {
        return transactions.execute(status -> {
            PaymentRefund refund = refunds.findForUpdate(refundId).orElseThrow(() ->
                    new ResponseStatusException(HttpStatus.NOT_FOUND, "REFUND_NOT_FOUND"));
            if ("PROCESSING".equals(refund.getStatus())) {
                refund.setFailureReason(reason);
                audit.record(null, "REFUND_OUTCOME_UNKNOWN", "PAYMENT_REFUND", refund.getId(),
                        "Daraja reversal outcome requires manual reconciliation", null);
            }
            return PaymentRefundResponse.from(refund);
        });
    }

    private PaymentRefundResponse recordReversalFailure(Long refundId, String reason) {
        return transactions.execute(status -> {
            PaymentRefund refund = refunds.findForUpdate(refundId).orElseThrow(() ->
                    new ResponseStatusException(HttpStatus.NOT_FOUND, "REFUND_NOT_FOUND"));
            if ("PROCESSING".equals(refund.getStatus())) {
                fail(refund, reason);
            }
            return PaymentRefundResponse.from(refund);
        });
    }

    private PaymentRefundResponse recordReversalAccepted(
            Long refundId, SecurityUser principal, Map<String, Object> response) {
        return transactions.execute(status -> {
            PaymentRefund refund = refunds.findForUpdate(refundId).orElseThrow(() ->
                    new ResponseStatusException(HttpStatus.NOT_FOUND, "REFUND_NOT_FOUND"));
            if (!"PROCESSING".equals(refund.getStatus())) {
                return PaymentRefundResponse.from(refund);
            }
            refund.setProviderConversationId(text(response.get("ConversationID")));
            refund.setOriginatorConversationId(text(response.get("OriginatorConversationID")));
            if (refund.getProviderConversationId().isBlank()
                    && refund.getOriginatorConversationId().isBlank()) {
                refund.setFailureReason(
                        "Daraja accepted the reversal request without a conversation ID; manual reconciliation is required");
            }
            audit.record(principal.user().getId(), "REFUND_APPROVED", "PAYMENT_REFUND", refund.getId(),
                    "Approved refund submitted to Daraja", null);
            return PaymentRefundResponse.from(refund);
        });
    }

    private JsonNode validReversalResult(JsonNode callback, boolean requireResultCode) {
        if (callback == null || !callback.isObject()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_MPESA_REVERSAL_CALLBACK");
        }
        JsonNode result = callback.get("Result");
        if (result == null || !result.isObject()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_MPESA_REVERSAL_CALLBACK");
        }
        String conversationId = result.path("ConversationID").asText("").trim();
        String originatorId = result.path("OriginatorConversationID").asText("").trim();
        if ((conversationId.isBlank() && originatorId.isBlank())
                || conversationId.length() > 120 || originatorId.length() > 120) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_MPESA_REVERSAL_CALLBACK");
        }
        if (requireResultCode) {
            JsonNode resultCode = result.get("ResultCode");
            if (resultCode == null || !resultCode.isIntegralNumber() || !resultCode.canConvertToInt()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_MPESA_REVERSAL_CALLBACK");
            }
            if (resultCode.asInt() == 0) {
                String transactionId = result.path("TransactionID").asText("");
                if (transactionId.isBlank() || transactionId.length() > 120) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_MPESA_REVERSAL_CALLBACK");
                }
            }
        }
        return result;
    }

    private void complete(PaymentRefund refund) {
        if ("COMPLETED".equals(refund.getStatus())) {
            return;
        }
        loyalty.reverseForRefund(refund);
        wallet.refund(refund);
        if (refund.getTicket() != null) {
            refund.getTicket().setStatus("REFUNDED");
        }
        refund.setFailureReason(null);
        refund.setStatus("COMPLETED");
        refund.setCompletedAt(OffsetDateTime.now());
        audit.record(null, "REFUND_COMPLETED", "PAYMENT_REFUND", refund.getId(),
                "Refund completed and loyalty balances adjusted", null);
    }

    private void fail(PaymentRefund refund, String reason) {
        refund.setStatus("FAILED");
        refund.setFailureReason(reason.isBlank() ? "Daraja rejected the reversal" : reason);
        releaseTicket(refund);
        audit.record(null, "REFUND_FAILED", "PAYMENT_REFUND", refund.getId(),
                "Daraja reversal failed", null);
    }

    private void releaseTicket(PaymentRefund refund) {
        if (refund.getTicket() != null && "REFUND_PENDING".equals(refund.getTicket().getStatus())) {
            refund.getTicket().setStatus("VALID");
        }
    }

    private RefundReviewResponse reviewResponse(
            PaymentRefund refund, List<AuditHistoryEntry> history) {
        String callbackStatus = "NOT_RECEIVED";
        for (AuditHistoryEntry entry : history) {
            if ("REFUND_CALLBACK_RECEIVED".equals(entry.action())) {
                callbackStatus = "RECEIVED";
            } else if ("REFUND_TIMEOUT".equals(entry.action())) {
                callbackStatus = "TIMED_OUT";
            }
        }
        if ("NOT_RECEIVED".equals(callbackStatus) && "PROCESSING".equals(refund.getStatus())) {
            callbackStatus = (refund.getProviderConversationId() == null
                    || refund.getProviderConversationId().isBlank())
                    && (refund.getOriginatorConversationId() == null
                    || refund.getOriginatorConversationId().isBlank())
                    ? "NO_PROVIDER_REFERENCE" : "AWAITING_CALLBACK";
        }
        return new RefundReviewResponse(
                refund.getId(),
                refund.getPayment().getId(),
                refund.getTicket() == null ? null : refund.getTicket().getId(),
                refund.getStatus(),
                refund.getAmount(),
                refund.getWalletAmountToReturn(),
                refund.getPointsToReturn(),
                refund.getReason(),
                refund.getReviewNote(),
                refund.getFailureReason(),
                refund.getProviderConversationId(),
                refund.getOriginatorConversationId(),
                refund.getProviderTransactionId(),
                callbackStatus,
                refund.getRequestedAt(),
                refund.getReviewedAt(),
                refund.getCompletedAt(),
                history);
    }

    private String text(Object value) {
        return value == null ? "" : value.toString();
    }

    private record ApprovalStart(PaymentRefundResponse completedResponse, Long refundId,
                                 String receipt, int amount, String paymentReference) {}
}
