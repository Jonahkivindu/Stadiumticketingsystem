package com.stadium_ticketing.service;

import com.stadium_ticketing.dto.request.StkPushRequest;
import com.stadium_ticketing.dto.response.AuditHistoryEntry;
import com.stadium_ticketing.dto.response.PaymentManualReviewResponse;
import com.stadium_ticketing.dto.response.PaymentResponse;
import com.stadium_ticketing.entity.*;
import com.stadium_ticketing.repository.*;
import com.stadium_ticketing.security.SecurityUser;
import com.stadium_ticketing.util.QrCodeService;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class PaymentService {
    private final PaymentRepository payments;
    private final ReservationRepository reservations;
    private final TicketRepository tickets;
    private final MatchSeatInventoryRepository inventory;
    private final TicketClassRepository ticketClasses;
    private final QrCodeService qrCodes;
    private final JdbcTemplate jdbc;
    private final LoyaltyService loyaltyService;
    private final TicketWalletService wallet;
    private final AuditService auditService;
    private final MatchService matches;

    public PaymentService(PaymentRepository payments, ReservationRepository reservations,
                         TicketRepository tickets, MatchSeatInventoryRepository inventory,
                         TicketClassRepository ticketClasses, QrCodeService qrCodes, JdbcTemplate jdbc,
                         LoyaltyService loyaltyService,
                         TicketWalletService wallet,
                         AuditService auditService,
                         MatchService matches) {
        this.payments = payments;
        this.reservations = reservations;
        this.tickets = tickets;
        this.inventory = inventory;
        this.ticketClasses = ticketClasses;
        this.qrCodes = qrCodes;
        this.jdbc = jdbc;
        this.loyaltyService = loyaltyService;
        this.wallet = wallet;
        this.auditService = auditService;
        this.matches = matches;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public StkPreparation prepareStkInitiation(SecurityUser principal, StkPushRequest request) {
        Reservation reservation = reservations.findForUpdate(request.reservationId()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "RESERVATION_NOT_FOUND"));
        if (!reservation.getCustomer().getId().equals(principal.user().getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "NOT_AUTHORIZED");
        }
        if (!"HELD".equals(reservation.getStatus())
                || !reservation.getExpiresAt().isAfter(OffsetDateTime.now())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "RESERVATION_EXPIRED");
        }
        matches.requireSaleableMatchForReservation(reservation.getMatch().getId());

        BigDecimal amount = reservation.getFinalPrice();
        BigDecimal walletAmount = wallet.reserveForCheckout(
                reservation.getCustomer(), reservation, request.walletAmount());
        BigDecimal amountAfterWallet = amount.subtract(walletAmount);
        BigDecimal pointsValue = loyaltyService.reserveForCheckout(
                reservation.getCustomer(), reservation, request.pointsToRedeem(), amountAfterWallet);
        BigDecimal mpesaDue = amountAfterWallet.subtract(pointsValue);
        if (mpesaDue.signum() < 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_CHECKOUT_AMOUNT");
        }
        if (mpesaDue.signum() == 0 && pointsValue.signum() == 0 && walletAmount.signum() == 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "ZERO_AMOUNT_CHECKOUT_NOT_SUPPORTED");
        }
        int mpesaAmount;
        try {
            mpesaAmount = mpesaDue.setScale(0, RoundingMode.UNNECESSARY).intValueExact();
        } catch (ArithmeticException exception) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "MPESA_AMOUNT_MUST_BE_WHOLE_KES");
        }
        String normalizedPhone = normalizePhone(request.phoneNumber());
        if (mpesaAmount > 0 && !normalizedPhone.matches("^254[17][0-9]{8}$")) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_MPESA_PHONE_NUMBER");
        }
        Payment payment = new Payment();
        payment.setReservation(reservation);
        payment.setReference("PAY-" + UUID.randomUUID());
        if (walletAmount.signum() > 0 && mpesaAmount == 0 && pointsValue.signum() == 0) {
            payment.setMethod("TICKET_WALLET");
        } else if (walletAmount.signum() == 0 && mpesaAmount == 0 && pointsValue.signum() > 0) {
            payment.setMethod("LOYALTY_POINTS");
        } else if (walletAmount.signum() == 0 && pointsValue.signum() == 0) {
            payment.setMethod("MPESA");
        } else {
            payment.setMethod("COMBINED");
        }
        payment.setStatus("INITIATED");
        payment.setAmount(amount);
        payment.setWalletAmount(walletAmount);
        payment.setPointsUsed(request.pointsToRedeem() == null ? 0L : request.pointsToRedeem());
        payment.setPointsValue(pointsValue);
        payment.setMpesaAmount(mpesaDue);
        payment.setMpesaPhoneNumber(normalizedPhone);
        reservation.setStatus("PAYMENT_PENDING");
        reservation.setUpdatedAt(OffsetDateTime.now());
        if (mpesaAmount > 0) {
            payment.setStatus("PENDING");
        }
        payments.saveAndFlush(payment);
        auditService.record(reservation.getCustomer().getId(), "PAYMENT_INITIATED", "PAYMENT",
                payment.getId(), "Checkout initiated with " + payment.getMethod(), null);

        if (mpesaAmount == 0) {
            payment.setStatus("SUCCESSFUL");
            payment.setCompletedAt(OffsetDateTime.now());
            issueTicket(payment);
            return new StkPreparation(null, null, 0, null, PaymentResponse.from(payment));
        }
        return new StkPreparation(payment.getId(), normalizedPhone, mpesaAmount,
                payment.getReference(), null);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public PaymentResponse recordStkInitiationResponse(Long paymentId, Map<String, Object> response) {
        Payment payment = payments.findForUpdateById(paymentId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "PAYMENT_NOT_FOUND"));
        if (!"PENDING".equals(payment.getStatus())) {
            return PaymentResponse.from(payment);
        }
        if (response == null) {
            return recordUnknownStkOutcome(payment,
                    "Daraja returned no response; manual reconciliation is required");
        }

        String merchantRequestId = text(response.get("MerchantRequestID"));
        String checkoutRequestId = text(response.get("CheckoutRequestID"));
        if (!merchantRequestId.isBlank()) {
            payment.setMerchantRequestId(merchantRequestId);
        }
        if (!checkoutRequestId.isBlank()) {
            payment.setCheckoutRequestId(checkoutRequestId);
        }

        String responseCode = text(response.get("ResponseCode"));
        if (!"0".equals(responseCode)) {
            if (responseCode.isBlank()) {
                return recordUnknownStkOutcome(payment,
                        "Daraja response could not confirm acceptance; manual reconciliation is required");
            }
            payment.setFailureReason(text(response.get("ResponseDescription")));
            Reservation reservation = reservations.findForUpdate(payment.getReservation().getId())
                    .orElseThrow(() -> new ResponseStatusException(
                            HttpStatus.NOT_FOUND, "RESERVATION_NOT_FOUND"));
            payment.setReservation(reservation);
            failInitiatedPayment(payment, reservation);
            return PaymentResponse.from(payment);
        }
        if (checkoutRequestId.isBlank()) {
            return recordUnknownStkOutcome(payment,
                    "Daraja accepted the request without a checkout ID; manual reconciliation is required");
        }
        payment.setStatus("PENDING");
        return PaymentResponse.from(payment);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public PaymentResponse recordUnknownStkOutcome(Long paymentId, String reason) {
        Payment payment = payments.findForUpdateById(paymentId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "PAYMENT_NOT_FOUND"));
        return recordUnknownStkOutcome(payment, reason);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public PaymentResponse recordKnownStkConfigurationFailure(Long paymentId, String reason) {
        Payment payment = payments.findForUpdateById(paymentId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "PAYMENT_NOT_FOUND"));
        Reservation reservation = reservations.findForUpdate(payment.getReservation().getId()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "RESERVATION_NOT_FOUND"));
        payment.setReservation(reservation);
        payment.setStatus("FAILED");
        payment.setFailureReason(reason);
        releaseReservation(reservation);
        recordReconciliation(payment, "FAILED", reason);
        auditService.record(reservation.getCustomer().getId(), "PAYMENT_FAILED", "PAYMENT",
                payment.getId(), "Daraja configuration failure prevented STK initiation", null);
        return PaymentResponse.from(payment);
    }

    @Transactional(readOnly = true)
    public PaymentResponse paymentResponse(Long paymentId) {
        Payment payment = payments.findById(paymentId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "PAYMENT_NOT_FOUND"));
        return PaymentResponse.from(payment);
    }

    private PaymentResponse recordUnknownStkOutcome(Payment payment, String reason) {
        payment.setStatus("PENDING");
        payment.setFailureReason(reason);
        recordReconciliation(payment, "PENDING", reason);
        auditService.record(payment.getReservation().getCustomer().getId(), "PAYMENT_OUTCOME_UNKNOWN", "PAYMENT",
                payment.getId(), "Daraja payment outcome requires manual reconciliation", null);
        return PaymentResponse.from(payment);
    }

    private void failInitiatedPayment(Payment payment, Reservation reservation) {
        payment.setStatus("FAILED");
        if (payment.getFailureReason() == null || payment.getFailureReason().isBlank()) {
            payment.setFailureReason("Daraja rejected the STK Push request");
        }
        releaseReservation(reservation);
        auditService.record(reservation.getCustomer().getId(), "PAYMENT_FAILED", "PAYMENT",
                payment.getId(), "Daraja rejected the STK Push request", null);
    }

    @Transactional
    public void processCallback(JsonNode callback) {
        if (!processCallbackIfAvailable(callback)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "PAYMENT_NOT_FOUND");
        }
    }

    public String validateCallback(JsonNode callback) {
        return parseStkCallback(callback).checkoutRequestId();
    }

    @Transactional
    public boolean processCallbackIfAvailable(JsonNode callback) {
        StkCallback stkCallback = parseStkCallback(callback);
        Payment payment = payments.findForCallback(stkCallback.checkoutRequestId()).orElse(null);
        if (payment == null) {
            return false;
        }
        if (List.of("SUCCESSFUL", "FAILED", "CANCELLED").contains(payment.getStatus())) {
            return true;
        }

        payment.setCallbackReceivedAt(OffsetDateTime.now());
        recordReconciliation(payment, "PENDING",
                "M-Pesa callback received; awaiting authenticated Daraja STK status query");
        return true;
    }

    private StkCallback parseStkCallback(JsonNode callback) {
        if (callback == null || !callback.isObject()) {
            throw invalidCallback();
        }
        JsonNode stk = callback.path("Body").path("stkCallback");
        JsonNode checkoutIdNode = stk.get("CheckoutRequestID");
        JsonNode resultCodeNode = stk.get("ResultCode");
        if (!stk.isObject() || checkoutIdNode == null || !checkoutIdNode.isTextual()
                || checkoutIdNode.asText().isBlank()
                || checkoutIdNode.asText().length() > 120
                || resultCodeNode == null || !resultCodeNode.isIntegralNumber()
                || !resultCodeNode.canConvertToInt()) {
            throw invalidCallback();
        }
        return new StkCallback(checkoutIdNode.asText());
    }

    @Transactional
    public void processReconciliation(String checkoutRequestId, Map<String, Object> providerResult) {
        if (checkoutRequestId == null || checkoutRequestId.isBlank()) {
            throw new IllegalArgumentException("Daraja checkout request ID is required for reconciliation");
        }
        Payment payment = payments.findForCallback(checkoutRequestId).orElse(null);
        if (payment == null || !"PENDING".equals(payment.getStatus())) {
            return;
        }
        if (providerResult == null) {
            recordReconciliation(payment, "PENDING", "Daraja returned no reconciliation result");
            return;
        }
        String responseCode = text(providerResult.get("ResponseCode"));
        if (!"0".equals(responseCode)) {
            recordReconciliation(payment, "PENDING",
                    "Daraja did not confirm the STK status query; reconciliation remains pending");
            return;
        }
        String resultCode = text(providerResult.get("ResultCode"));
        String resultDescription = text(providerResult.get("ResultDesc"));
        if (resultCode.isBlank()) {
            recordReconciliation(payment, "PENDING",
                    resultDescription.isBlank() ? "M-Pesa reports that the transaction is still processing"
                            : resultDescription);
            return;
        }

        if ("0".equals(resultCode)) {
            String mismatch = successfulQueryMismatch(payment, providerResult, checkoutRequestId);
            if (mismatch != null) {
                recordReconciliation(payment, "MISMATCH", mismatch);
                payment.setFailureReason(mismatch);
                auditService.record(payment.getReservation().getCustomer().getId(), "PAYMENT_MISMATCH",
                        "PAYMENT", payment.getId(), mismatch, null);
                return;
            }
        }

        Reservation reservation = reservations.findForUpdate(payment.getReservation().getId()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "RESERVATION_NOT_FOUND"));
        payment.setReservation(reservation);
        if ("0".equals(resultCode)) {
            payment.setStatus("SUCCESSFUL");
            payment.setFailureReason(null);
            payment.setCompletedAt(OffsetDateTime.now());
            String receipt = text(providerResult.get("MpesaReceiptNumber"));
            if (!receipt.isBlank()) {
                payment.setMpesaReceiptNumber(receipt);
            }
            if ("PAYMENT_PENDING".equals(reservation.getStatus())
                    && reservation.getExpiresAt().isAfter(OffsetDateTime.now())) {
                if (recordTerminalMatchPayment(payment, reservation)) {
                    return;
                }
                if (issueTicket(payment)) {
                    recordReconciliation(payment, "MATCHED", "Payment verified by Daraja STK query");
                }
            } else {
                loyaltyService.releaseRedemption(reservation.getId());
                wallet.releaseReservation(reservation.getId());
                recordReconciliation(payment, "PENDING",
                        "Daraja verified payment after reservation expiry; manual refund review required");
                auditService.record(reservation.getCustomer().getId(), "PAYMENT_LATE", "PAYMENT",
                        payment.getId(), "Successful payment requires manual reconciliation", null);
            }
            return;
        }

        payment.setStatus("FAILED");
        payment.setFailureReason(resultDescription.isBlank()
                ? "Daraja confirmed that the STK transaction did not complete" : resultDescription);
        releaseReservation(reservation);
        recordReconciliation(payment, "FAILED", payment.getFailureReason());
        auditService.record(reservation.getCustomer().getId(), "PAYMENT_FAILED", "PAYMENT",
                payment.getId(), "Daraja reconciliation confirmed payment failure", null);
    }

    private boolean issueTicket(Payment payment) {
        Reservation reservation = payment.getReservation();
        MatchSeatInventory matchSeat = inventory.findForUpdate(
                        reservation.getMatch().getId(), reservation.getSeat().getId())
                .orElseThrow(() -> new IllegalStateException("Reservation inventory row is missing"));
        reservation.setInventory(matchSeat);
        if (!"HELD".equals(matchSeat.getStatus())) {
            loyaltyService.releaseRedemption(reservation.getId());
            wallet.releaseReservation(reservation.getId());
            recordReconciliation(payment, "MISMATCH",
                    "Successful payment but reserved seat is no longer held");
            return false;
        }
        Ticket ticket = new Ticket();
        ticket.setTicketNumber("TKT-" + UUID.randomUUID().toString().toUpperCase());
        ticket.setReservation(reservation);
        ticket.setPaymentId(payment.getId());
        ticket.setCustomer(reservation.getCustomer());
        ticket.setMatch(reservation.getMatch());
        ticket.setSeat(reservation.getSeat());
        ticket.setTicketClass(reservation.getSeat().getRow().getSection().getTicketClass());
        ticket.setOriginalPrice(reservation.getOriginalPrice());
        ticket.setDiscountAmount(reservation.getDiscountAmount());
        ticket.setDiscountNameSnapshot(reservation.getDiscountNameSnapshot());
        ticket.setDiscountTypeSnapshot(reservation.getDiscountTypeSnapshot());
        ticket.setDiscountValueSnapshot(reservation.getDiscountValueSnapshot());
        ticket.setFinalPrice(reservation.getFinalPrice());
        ticket.setMatchTitleSnapshot(reservation.getMatch().getTitle());
        ticket.setStandNameSnapshot(reservation.getSeat().getRow().getSection().getStand().getName());
        ticket.setSectionNameSnapshot(reservation.getSeat().getRow().getSection().getName());
        ticket.setRowLabelSnapshot(reservation.getSeat().getRow().getRowLabel());
        ticket.setSeatNumberSnapshot(reservation.getSeat().getSeatNumber());
        ticket.setSeatCodeSnapshot(reservation.getSeat().getSeatCode());
        String token = qrCodes.createOpaqueToken();
        ticket.setQrTokenHash(qrCodes.hashToken(token));
        ticket.setQrTokenEncrypted(qrCodes.encryptToken(token));
        ticket.setStatus("VALID");
        tickets.save(ticket);
        wallet.confirmCheckout(payment, ticket);
        auditService.record(reservation.getCustomer().getId(), "TICKET_ISSUED", "TICKET",
                ticket.getId(), "Ticket issued after payment confirmation", null);
        loyaltyService.confirmRedemption(payment);
        loyaltyService.earnOnPurchase(payment);

        reservation.setStatus("CONFIRMED");
        reservation.setUpdatedAt(OffsetDateTime.now());
        if (reservation.getDiscount() != null) {
            Discount discount = reservation.getDiscount();
            if (discount.getTicketsReserved() > 0) {
                discount.setTicketsReserved(discount.getTicketsReserved() - 1);
            }
            discount.setTicketsSold(discount.getTicketsSold() + 1);
        }
        matchSeat.setStatus("BOOKED");
        matchSeat.setHoldExpiresAt(null);
        matchSeat.setUpdatedAt(OffsetDateTime.now());
        reservation.getEntitlement().setStatus("OWNED");
        reservation.getEntitlement().setUpdatedAt(OffsetDateTime.now());
        return true;
    }

    private void releaseReservation(Reservation reservation) {
        if (List.of("HELD", "PAYMENT_PENDING").contains(reservation.getStatus())) {
            MatchSeatInventory matchSeat = inventory.findForUpdate(
                            reservation.getMatch().getId(), reservation.getSeat().getId())
                    .orElseThrow(() -> new IllegalStateException("Reservation inventory row is missing"));
            reservation.setInventory(matchSeat);
            reservation.setStatus("CANCELLED");
            reservation.setUpdatedAt(OffsetDateTime.now());
            matchSeat.setStatus("AVAILABLE");
            matchSeat.setHoldExpiresAt(null);
            matchSeat.setUpdatedAt(OffsetDateTime.now());
            reservation.getEntitlement().setStatus("RELEASED");
            reservation.getEntitlement().setUpdatedAt(OffsetDateTime.now());
            if (reservation.getDiscount() != null && reservation.getDiscount().getTicketsReserved() > 0) {
                reservation.getDiscount().setTicketsReserved(reservation.getDiscount().getTicketsReserved() - 1);
            }

            loyaltyService.releaseRedemption(reservation.getId());
            wallet.releaseReservation(reservation.getId());
        }
    }

    private boolean recordTerminalMatchPayment(Payment payment, Reservation reservation) {
        Match match = matches.getForLifecycleCheck(reservation.getMatch().getId());
        if (!List.of("CANCELLED", "COMPLETED").contains(match.getMatchStatus())) {
            return false;
        }
        releaseReservation(reservation);
        String message = "Successful payment received after match became "
                + match.getMatchStatus().toLowerCase()
                + "; manual refund review required";
        recordReconciliation(payment, "PENDING", message);
        auditService.record(reservation.getCustomer().getId(), "PAYMENT_MATCH_NOT_SALEABLE", "PAYMENT",
                payment.getId(), message, null);
        return true;
    }

    @Transactional(readOnly = true)
    public PaymentResponse get(SecurityUser principal, Long paymentId) {
        Payment payment = payments.findById(paymentId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "PAYMENT_NOT_FOUND"));
        if (!payment.getReservation().getCustomer().getId().equals(principal.user().getId())
                && principal.getAuthorities().stream().noneMatch(a -> a.getAuthority().equals("ROLE_SUPER_ADMIN"))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "NOT_AUTHORIZED");
        }
        return PaymentResponse.from(payment);
    }

    @Transactional(readOnly = true)
    public List<PaymentResponse> mine(SecurityUser principal) {
        return payments.findByReservationCustomerIdOrderByCreatedAtDesc(principal.user().getId())
                .stream().map(PaymentResponse::from).toList();
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    public List<PaymentManualReviewResponse> unresolvedPayments() {
        return payments.findPendingWithoutQueryableCheckoutId(PageRequest.of(0, 100)).stream()
                .map(payment -> PaymentManualReviewResponse.from(
                        payment, auditService.history("PAYMENT", payment.getId())))
                .toList();
    }

    @Transactional
    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    public PaymentManualReviewResponse recordUnresolvedPaymentReview(
            SecurityUser actor, Long paymentId, String note) {
        Payment payment = payments.findForUpdateById(paymentId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "PAYMENT_NOT_FOUND"));
        if (!"PENDING".equals(payment.getStatus()) || hasQueryableCheckoutId(payment.getCheckoutRequestId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "PAYMENT_NOT_REQUIRING_MANUAL_REVIEW");
        }
        auditService.record(actor.user().getId(), "PAYMENT_MANUAL_REVIEW", "PAYMENT", payment.getId(),
                "Unresolved M-Pesa payment reviewed: " + note, null);
        List<AuditHistoryEntry> history = auditService.history("PAYMENT", payment.getId());
        return PaymentManualReviewResponse.from(payment, history);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    public ManualReconciliationPreparation prepareManualReconciliation(
            SecurityUser actor, Long paymentId) {
        requireFinance(actor);
        Payment payment = payments.findById(paymentId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "PAYMENT_NOT_FOUND"));
        if (!"PENDING".equals(payment.getStatus()) || !hasQueryableCheckoutId(payment.getCheckoutRequestId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "PAYMENT_NOT_RECONCILABLE");
        }
        return new ManualReconciliationPreparation(payment.getId(), payment.getCheckoutRequestId());
    }

    @Transactional
    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    public PaymentResponse completeManualReconciliation(
            SecurityUser actor, ManualReconciliationPreparation preparation,
            Map<String, Object> providerResult) {
        requireFinance(actor);
        Payment payment = payments.findForUpdateById(preparation.paymentId()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "PAYMENT_NOT_FOUND"));
        if (!preparation.checkoutRequestId().equals(payment.getCheckoutRequestId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "PAYMENT_NOT_RECONCILABLE");
        }
        if (providerResult == null) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "MPESA_EMPTY_QUERY_RESPONSE");
        }
        processReconciliation(preparation.checkoutRequestId(), providerResult);
        payment = payments.findById(preparation.paymentId()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "PAYMENT_NOT_FOUND"));
        auditService.record(actor.user().getId(), "PAYMENT_RECONCILED", "PAYMENT",
                preparation.paymentId(), "Finance officer requested Daraja reconciliation", null);
        return PaymentResponse.from(payment);
    }

    private boolean hasQueryableCheckoutId(String checkoutRequestId) {
        return checkoutRequestId != null && !checkoutRequestId.isBlank();
    }

    private String successfulQueryMismatch(Payment payment, Map<String, Object> providerResult,
                                           String checkoutRequestId) {
        Object checkoutValue = providerResult.get("CheckoutRequestID");
        if (checkoutValue != null) {
            String suppliedCheckoutId = text(checkoutValue).trim();
            if (!suppliedCheckoutId.isBlank() && !checkoutRequestId.equals(suppliedCheckoutId)) {
                return "Daraja checkout request ID did not match the pending payment";
            }
        }

        Object receiptValue = providerResult.get("MpesaReceiptNumber");
        if (receiptValue != null) {
            String suppliedReceipt = text(receiptValue).trim();
            if (!suppliedReceipt.isBlank() && payment.getMpesaReceiptNumber() != null
                    && !payment.getMpesaReceiptNumber().isBlank()
                    && !payment.getMpesaReceiptNumber().equals(suppliedReceipt)) {
                return "Daraja receipt did not match the pending payment";
            }
        }

        Object amountValue = providerResult.get("Amount");
        if (amountValue == null) {
            amountValue = providerResult.get("TransactionAmount");
        }
        if (amountValue != null) {
            try {
                BigDecimal suppliedAmount = new BigDecimal(text(amountValue).trim());
                if (payment.getMpesaAmount() != null
                        && payment.getMpesaAmount().compareTo(suppliedAmount) != 0) {
                    return "Daraja amount did not match the pending payment";
                }
            } catch (NumberFormatException exception) {
                return "Daraja amount was invalid";
            }
        }

        Object phoneValue = providerResult.get("PhoneNumber");
        if (phoneValue == null) {
            phoneValue = providerResult.get("PartyA");
        }
        if (phoneValue != null) {
            String suppliedPhone = normalizePhone(text(phoneValue));
            if (!suppliedPhone.isBlank() && payment.getMpesaPhoneNumber() != null
                    && !payment.getMpesaPhoneNumber().isBlank()
                    && !normalizePhone(payment.getMpesaPhoneNumber()).equals(suppliedPhone)) {
                return "Daraja phone number did not match the pending payment";
            }
        }
        return null;
    }

    private void requireFinance(SecurityUser actor) {
        boolean allowed = actor.getAuthorities().stream()
                .anyMatch(authority -> Set.of("ROLE_FINANCE_OFFICER", "ROLE_SUPER_ADMIN")
                        .contains(authority.getAuthority()));
        if (!allowed) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "NOT_AUTHORIZED");
        }
    }

    private String normalizePhone(String phone) {
        if (phone == null) {
            return "";
        }
        String normalized = phone.replaceAll("[^0-9]", "");
        if (normalized.startsWith("0")) {
            normalized = "254" + normalized.substring(1);
        } else if (normalized.startsWith("7") || normalized.startsWith("1")) {
            normalized = "254" + normalized;
        }
        return normalized;
    }

    private ResponseStatusException invalidCallback() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_MPESA_CALLBACK");
    }

    private String text(Object value) {
        return value == null ? "" : value.toString();
    }

    private void recordReconciliation(Payment payment, String status, String message) {
        jdbc.update("""
                INSERT INTO payment_reconciliations
                    (payment_id, reconciliation_status, reconciliation_message)
                VALUES (?, ?, ?)
                """, payment.getId(), status, message);
    }

    public record StkPreparation(Long paymentId, String phoneNumber, int amount,
                                 String paymentReference, PaymentResponse immediateResponse) {}

    public record ManualReconciliationPreparation(Long paymentId, String checkoutRequestId) {}

    private record StkCallback(String checkoutRequestId) {}
}
