package com.stadium_ticketing.service;

import com.stadium_ticketing.dto.request.LoyaltySettingsRequest;
import com.stadium_ticketing.dto.response.*;
import com.stadium_ticketing.entity.*;
import com.stadium_ticketing.repository.*;
import com.stadium_ticketing.security.SecurityUser;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.List;

@Service
public class LoyaltyService {
    private final LoyaltyAccountRepository accounts;
    private final LoyaltyTransactionRepository transactions;
    private final LoyaltySettingsRepository settings;
    private final LoyaltyPointHoldRepository holds;

    public LoyaltyService(LoyaltyAccountRepository accounts,
                         LoyaltyTransactionRepository transactions,
                         LoyaltySettingsRepository settings,
                         LoyaltyPointHoldRepository holds) {
        this.accounts = accounts;
        this.transactions = transactions;
        this.settings = settings;
        this.holds = holds;
    }

    @Transactional
    public void createAccount(AppUser user) {
        if (accounts.findByCustomerId(user.getId()).isPresent()) {
            return;
        }
        LoyaltyAccount account = new LoyaltyAccount();
        account.setCustomer(user);
        accounts.save(account);
    }

    @Transactional(readOnly = true)
    public LoyaltySummaryResponse summary(SecurityUser principal) {
        LoyaltyAccount account = accounts.findByCustomerId(principal.user().getId()).orElse(null);
        if (account == null) {
            return new LoyaltySummaryResponse(0L, 0L, 0L, 0L, 0L, BigDecimal.ZERO);
        }
        long reversed = transactions.findByAccountCustomerIdOrderByCreatedAtDesc(principal.user().getId())
                .stream().filter(transaction -> "REVERSED".equals(transaction.getType()))
                .mapToLong(LoyaltyTransaction::getPoints).sum();
        BigDecimal value = settings.findById(1L)
                .map(LoyaltySettings::getKesPerPoint)
                .orElse(BigDecimal.ZERO)
                .multiply(BigDecimal.valueOf(account.getAvailablePoints()))
                .setScale(2, RoundingMode.HALF_UP);
        return new LoyaltySummaryResponse(account.getAvailablePoints(), account.getReservedPoints(),
                account.getLifetimeEarnedPoints(), account.getLifetimeRedeemedPoints(), reversed, value);
    }

    @Transactional(readOnly = true)
    public List<LoyaltyTransactionResponse> history(SecurityUser principal) {
        return transactions.findByAccountCustomerIdOrderByCreatedAtDesc(principal.user().getId())
                .stream().map(LoyaltyTransactionResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public LoyaltySettingsResponse currentSettings() {
        return settings.findById(1L).map(LoyaltySettingsResponse::from)
                .orElseThrow(() -> new IllegalStateException("Loyalty settings row is missing"));
    }

    @Transactional
    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    public LoyaltySettingsResponse updateSettings(LoyaltySettingsRequest request) {
        if (request.minimumRedemptionPoints() < 0
                || (request.maximumRedemptionPercentage() != null
                && (request.maximumRedemptionPercentage().signum() < 0
                || request.maximumRedemptionPercentage().compareTo(BigDecimal.valueOf(100)) > 0))
                || (request.maximumRedemptionAmount() != null
                && request.maximumRedemptionAmount().signum() < 0)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_LOYALTY_SETTINGS");
        }
        if (request.redemptionEnabled() && request.kesPerPoint().signum() <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "KES_PER_POINT_REQUIRED_FOR_REDEMPTION");
        }
        LoyaltySettings setting = settings.findById(1L).orElseThrow(() ->
                new IllegalStateException("Loyalty settings row is missing"));
        setting.setPointsPerKes(request.pointsPerKes());
        setting.setKesPerPoint(request.kesPerPoint());
        setting.setMinimumRedemptionPoints(request.minimumRedemptionPoints());
        setting.setMaximumRedemptionPercentage(request.maximumRedemptionPercentage());
        setting.setMaximumRedemptionAmount(request.maximumRedemptionAmount());
        setting.setEligiblePurchaseAmount(request.eligiblePurchaseAmount());
        setting.setRedemptionEnabled(request.redemptionEnabled());
        setting.setEarningEnabled(request.earningEnabled());
        setting.setUpdatedAt(OffsetDateTime.now());
        return LoyaltySettingsResponse.from(settings.save(setting));
    }

    @Transactional
    public void earnOnPurchase(Payment payment) {
        LoyaltySettings setting = settings.findById(1L).orElse(null);
        if (setting == null || !setting.isEarningEnabled()
                || payment.getMpesaAmount().compareTo(setting.getEligiblePurchaseAmount()) < 0
                || setting.getPointsPerKes().signum() <= 0) {
            return;
        }
        LoyaltyAccount account = accounts.findForUpdate(payment.getReservation().getCustomer().getId())
                .orElseGet(() -> {
                    LoyaltyAccount created = new LoyaltyAccount();
                    created.setCustomer(payment.getReservation().getCustomer());
                    return accounts.save(created);
                });
        long points = payment.getMpesaAmount()
                .multiply(setting.getPointsPerKes()).setScale(0, RoundingMode.FLOOR).longValueExact();
        if (points <= 0) {
            return;
        }
        account.setAvailablePoints(Math.addExact(account.getAvailablePoints(), points));
        account.setLifetimeEarnedPoints(account.getLifetimeEarnedPoints() + points);
        account.setUpdatedAt(OffsetDateTime.now());
        LoyaltyTransaction transaction = new LoyaltyTransaction();
        transaction.setAccount(account);
        transaction.setType("EARNED");
        transaction.setPoints(points);
        transaction.setDescription("Points earned from ticket purchase");
        transaction.setReferenceType("PAYMENT");
        transaction.setReferenceId(payment.getId());
        transactions.save(transaction);
    }

    @Transactional
    public BigDecimal reserveForCheckout(AppUser customer, Reservation reservation, Long points,
                                         BigDecimal remainingCheckoutAmount) {
        if (points == null || points == 0) {
            return BigDecimal.ZERO;
        }
        LoyaltySettings setting = settings.findById(1L).orElseThrow(() ->
                new IllegalStateException("Loyalty settings row is missing"));
        if (!setting.isRedemptionEnabled() || setting.getKesPerPoint().signum() <= 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "LOYALTY_REDEMPTION_DISABLED");
        }
        if (holds.findForReservation(reservation.getId()).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "LOYALTY_POINTS_ALREADY_RESERVED");
        }
        LoyaltyAccount account = accounts.findForUpdate(customer.getId()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.CONFLICT, "LOYALTY_ACCOUNT_NOT_FOUND"));
        if (points > account.getAvailablePoints()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "INSUFFICIENT_LOYALTY_POINTS");
        }
        if (points < setting.getMinimumRedemptionPoints()) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "MINIMUM_REDEMPTION_NOT_MET");
        }
        BigDecimal value = setting.getKesPerPoint().multiply(BigDecimal.valueOf(points))
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal maximumValue = reservation.getFinalPrice().min(remainingCheckoutAmount);
        if (setting.getMaximumRedemptionPercentage() != null) {
            BigDecimal percentLimit = reservation.getFinalPrice()
                    .multiply(setting.getMaximumRedemptionPercentage())
                    .divide(BigDecimal.valueOf(100), 2, RoundingMode.DOWN);
            maximumValue = maximumValue.min(percentLimit);
        }
        if (setting.getMaximumRedemptionAmount() != null) {
            maximumValue = maximumValue.min(setting.getMaximumRedemptionAmount());
        }
        if (value.compareTo(maximumValue) > 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "MAXIMUM_REDEMPTION_LIMIT_EXCEEDED");
        }

        account.setAvailablePoints(account.getAvailablePoints() - points);
        account.setReservedPoints(account.getReservedPoints() + points);
        account.setUpdatedAt(OffsetDateTime.now());
        LoyaltyPointHold hold = new LoyaltyPointHold();
        hold.setAccount(account);
        hold.setReservation(reservation);
        hold.setPointsReserved(points);
        hold.setStatus("RESERVED");
        hold.setExpiresAt(reservation.getExpiresAt());
        holds.save(hold);
        record(account, "RESERVED", points, "Points reserved for ticket checkout",
                "RESERVATION", reservation.getId());
        return value;
    }

    @Transactional
    public void confirmRedemption(Payment payment) {
        if (payment.getPointsUsed() == null || payment.getPointsUsed() == 0) {
            return;
        }
        LoyaltyPointHold hold = holds.findForReservation(payment.getReservation().getId()).orElseThrow(() ->
                new IllegalStateException("Reserved loyalty points hold is missing"));
        if (!"RESERVED".equals(hold.getStatus())) {
            return;
        }
        LoyaltyAccount account = hold.getAccount();
        account.setReservedPoints(account.getReservedPoints() - hold.getPointsReserved());
        account.setLifetimeRedeemedPoints(account.getLifetimeRedeemedPoints() + hold.getPointsReserved());
        account.setUpdatedAt(OffsetDateTime.now());
        hold.setStatus("CONFIRMED");
        record(account, "REDEEMED", hold.getPointsReserved(), "Points used for ticket purchase",
                "PAYMENT", payment.getId());
    }

    @Transactional
    public void releaseRedemption(Long reservationId) {
        LoyaltyPointHold hold = holds.findForReservation(reservationId).orElse(null);
        if (hold == null || !"RESERVED".equals(hold.getStatus())) {
            return;
        }
        LoyaltyAccount account = hold.getAccount();
        account.setReservedPoints(account.getReservedPoints() - hold.getPointsReserved());
        account.setAvailablePoints(account.getAvailablePoints() + hold.getPointsReserved());
        account.setUpdatedAt(OffsetDateTime.now());
        hold.setStatus("RELEASED");
        record(account, "RELEASED", hold.getPointsReserved(), "Reserved points released",
                "RESERVATION", reservationId);
    }

    @Transactional
    public void reverseForRefund(PaymentRefund refund) {
        Payment payment = refund.getPayment();
        LoyaltyAccount account = accounts.findForUpdate(payment.getReservation().getCustomer().getId())
                .orElseThrow(() -> new IllegalStateException("Customer loyalty account is missing"));

        if (refund.getPointsToReturn() > 0
                && !transactions.existsByReferenceTypeAndReferenceIdAndType(
                "REFUND_REDEMPTION", refund.getId(), "REVERSED")) {
            account.setAvailablePoints(Math.addExact(account.getAvailablePoints(), refund.getPointsToReturn()));
            account.setLifetimeRedeemedPoints(Math.max(0,
                    account.getLifetimeRedeemedPoints() - refund.getPointsToReturn()));
            record(account, "REVERSED", refund.getPointsToReturn(),
                    "Redeemed points returned for refunded payment",
                    "REFUND_REDEMPTION", refund.getId());
        }

        if (!transactions.existsByReferenceTypeAndReferenceIdAndType(
                "REFUND_EARNING", refund.getId(), "REVERSED")) {
            long earnedPoints = transactions.findByReferenceTypeAndReferenceId("PAYMENT", payment.getId())
                    .stream()
                    .filter(transaction -> "EARNED".equals(transaction.getType()))
                    .mapToLong(LoyaltyTransaction::getPoints)
                    .sum();
            if (earnedPoints > 0) {
                account.setAvailablePoints(Math.subtractExact(account.getAvailablePoints(), earnedPoints));
                record(account, "REVERSED", earnedPoints,
                        "Points earned from refunded payment reversed",
                        "REFUND_EARNING", refund.getId());
            }
        }
        account.setUpdatedAt(OffsetDateTime.now());
    }

    private void record(LoyaltyAccount account, String type, long points, String description,
                        String referenceType, Long referenceId) {
        LoyaltyTransaction transaction = new LoyaltyTransaction();
        transaction.setAccount(account);
        transaction.setType(type);
        transaction.setPoints(points);
        transaction.setDescription(description);
        transaction.setReferenceType(referenceType);
        transaction.setReferenceId(referenceId);
        transactions.save(transaction);
    }
}
