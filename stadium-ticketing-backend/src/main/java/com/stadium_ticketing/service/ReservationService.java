package com.stadium_ticketing.service;

import com.stadium_ticketing.dto.request.ReservationRequest;
import com.stadium_ticketing.dto.response.ReservationResponse;
import com.stadium_ticketing.entity.*;
import com.stadium_ticketing.repository.*;
import com.stadium_ticketing.security.SecurityUser;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class ReservationService {
    private final ReservationRepository reservations;
    private final EntitlementRepository entitlements;
    private final MatchSeatInventoryRepository inventory;
    private final MatchTicketPriceRepository prices;
    private final SeatRepository seats;
    private final MatchService matches;
    private final JdbcTemplate jdbc;
    private final DiscountRepository discounts;
    private final LoyaltyService loyaltyService;
    private final TicketWalletService wallet;
    private final AuditService auditService;

    public ReservationService(ReservationRepository reservations,
                              EntitlementRepository entitlements,
                              MatchSeatInventoryRepository inventory,
                              MatchTicketPriceRepository prices,
                              SeatRepository seats,
                              MatchService matches,
                              JdbcTemplate jdbc,
                              DiscountRepository discounts,
                              LoyaltyService loyaltyService,
                              TicketWalletService wallet,
                              AuditService auditService) {
        this.reservations = reservations;
        this.entitlements = entitlements;
        this.inventory = inventory;
        this.prices = prices;
        this.seats = seats;
        this.matches = matches;
        this.jdbc = jdbc;
        this.discounts = discounts;
        this.loyaltyService = loyaltyService;
        this.wallet = wallet;
        this.auditService = auditService;
    }

    @Transactional
    @PreAuthorize("hasRole('CUSTOMER')")
    public ReservationResponse create(SecurityUser principal, ReservationRequest request) {
        Match match = matches.requireSaleableMatchForReservation(request.matchId());
        OffsetDateTime now = OffsetDateTime.now();
        Long customerId = principal.user().getId();
        Seat seat = seats.findForUpdate(request.seatId()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "SEAT_NOT_FOUND"));
        if (!"ACTIVE".equals(seat.getSeatStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "SEAT_NOT_AVAILABLE");
        }

        MatchSeatInventory matchSeat = inventory.findForUpdate(request.matchId(), request.seatId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "SEAT_NOT_AVAILABLE"));
        if (!"AVAILABLE".equals(matchSeat.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "SEAT_NOT_AVAILABLE");
        }

        List<Long> claimed = jdbc.query("""
                INSERT INTO customer_match_entitlements
                    (customer_id, match_id, seat_id, entitlement_status, created_at, updated_at)
                VALUES (?, ?, ?, 'RESERVED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                ON CONFLICT (customer_id, match_id, seat_id) DO UPDATE
                    SET entitlement_status = 'RESERVED', updated_at = CURRENT_TIMESTAMP
                    WHERE customer_match_entitlements.entitlement_status = 'RELEASED'
                RETURNING entitlement_id
                """, (rs, rowNum) -> rs.getLong(1), customerId, request.matchId(), seat.getId());
        if (claimed.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "SEAT_NOT_AVAILABLE");
        }
        CustomerMatchEntitlement entitlement = entitlements.findById(claimed.get(0))
                .orElseThrow(() -> new IllegalStateException("Entitlement claim was not persisted"));

        Long ticketClassId = seat.getRow().getSection().getTicketClass().getId();
        MatchTicketPrice price = prices.findByMatchIdAndTicketClassIdAndActiveTrue(
                        match.getId(), ticketClassId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "PRICE_NOT_CONFIGURED"));

        Discount discount = discounts.findFirstApplicableForUpdate(
                match.getId(), ticketClassId, now);
        java.math.BigDecimal discountAmount = java.math.BigDecimal.ZERO;
        if (discount != null) {
            discountAmount = calculateDiscount(price.getPrice(), discount);
            discount.setTicketsReserved(discount.getTicketsReserved() + 1);
        }
        entitlement.setStatus("RESERVED");
        entitlement.setSeat(seat);
        entitlement.setUpdatedAt(OffsetDateTime.now());

        OffsetDateTime expiresAt = now.plusMinutes(10);
        matchSeat.setStatus("HELD");
        matchSeat.setHoldExpiresAt(expiresAt);
        matchSeat.setUpdatedAt(OffsetDateTime.now());

        Reservation reservation = new Reservation();
        reservation.setReference("RES-" + UUID.randomUUID());
        reservation.setCustomer(principal.user());
        reservation.setMatch(match);
        reservation.setSeat(seat);
        reservation.setInventory(matchSeat);
        reservation.setEntitlement(entitlement);
        reservation.setOriginalPrice(price.getPrice());
        reservation.setDiscount(discount);
        reservation.setDiscountAmount(discountAmount);
        reservation.setFinalPrice(price.getPrice().subtract(discountAmount));
        if (discount != null) {
            reservation.setDiscountNameSnapshot(discount.getName());
            reservation.setDiscountTypeSnapshot(discount.getType());
            reservation.setDiscountValueSnapshot(discount.getValue());
        }
        reservation.setStatus("HELD");
        reservation.setExpiresAt(expiresAt);

        Reservation saved = reservations.save(reservation);
        auditService.record(customerId, "RESERVATION_CREATED", "RESERVATION", saved.getId(),
                "Seat held for match checkout", null);
        return ReservationResponse.from(saved);
    }

    public ReservationResponse get(SecurityUser principal, Long id) {
        Reservation reservation = reservations.findById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "RESERVATION_NOT_FOUND"));
        if (!reservation.getCustomer().getId().equals(principal.user().getId())
                && !principal.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_SUPER_ADMIN"))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "NOT_AUTHORIZED");
        }
        return ReservationResponse.from(reservation);
    }

    public List<ReservationResponse> mine(SecurityUser principal) {
        return reservations.findByCustomerIdOrderByCreatedAtDesc(principal.user().getId())
                .stream().map(ReservationResponse::from).toList();
    }

    @Transactional
    @PreAuthorize("hasRole('CUSTOMER')")
    public ReservationResponse cancel(SecurityUser principal, Long id) {
        Reservation reservation = reservations.findForUpdate(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "RESERVATION_NOT_FOUND"));
        if (!reservation.getCustomer().getId().equals(principal.user().getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "NOT_AUTHORIZED");
        }
        if (!"HELD".equals(reservation.getStatus()) && !"PAYMENT_PENDING".equals(reservation.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "RESERVATION_NOT_CANCELLABLE");
        }

        reservation.setStatus("CANCELLED");
        reservation.setUpdatedAt(OffsetDateTime.now());
        MatchSeatInventory matchSeat = reservation.getInventory();
        matchSeat.setStatus("AVAILABLE");
        matchSeat.setHoldExpiresAt(null);
        matchSeat.setUpdatedAt(OffsetDateTime.now());
        reservation.getEntitlement().setStatus("RELEASED");
        reservation.getEntitlement().setUpdatedAt(OffsetDateTime.now());
        releaseDiscount(reservation);
        loyaltyService.releaseRedemption(reservation.getId());
        wallet.releaseReservation(reservation.getId());
        auditService.record(principal.user().getId(), "RESERVATION_CANCELLED", "RESERVATION",
                reservation.getId(), "Reservation cancelled by customer", null);
        return ReservationResponse.from(reservation);
    }

    private java.math.BigDecimal calculateDiscount(java.math.BigDecimal price, Discount discount) {
        java.math.BigDecimal amount;
        if ("FIXED_AMOUNT".equals(discount.getType())) {
            amount = discount.getValue();
        } else {
            amount = price.multiply(discount.getValue())
                    .divide(java.math.BigDecimal.valueOf(100), 2, java.math.RoundingMode.HALF_UP);
        }
        if (discount.getMaximumDiscountAmount() != null
                && amount.compareTo(discount.getMaximumDiscountAmount()) > 0) {
            amount = discount.getMaximumDiscountAmount();
        }
        return amount.min(price).setScale(2, java.math.RoundingMode.HALF_UP);
    }

    private void releaseDiscount(Reservation reservation) {
        Discount discount = reservation.getDiscount();
        if (discount != null && discount.getTicketsReserved() > 0) {
            discount.setTicketsReserved(discount.getTicketsReserved() - 1);
        }
    }
}
