package com.stadium_ticketing.scheduler;

import com.stadium_ticketing.entity.MatchSeatInventory;
import com.stadium_ticketing.entity.Reservation;
import com.stadium_ticketing.repository.ReservationRepository;
import com.stadium_ticketing.service.LoyaltyService;
import com.stadium_ticketing.service.AuditService;
import com.stadium_ticketing.service.TicketWalletService;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;

@Component
public class ReservationExpiryService {
    private final ReservationRepository reservations;
    private final LoyaltyService loyaltyService;
    private final AuditService auditService;
    private final TicketWalletService wallet;

    public ReservationExpiryService(ReservationRepository reservations,
                                    LoyaltyService loyaltyService, AuditService auditService,
                                    TicketWalletService wallet) {
        this.reservations = reservations;
        this.loyaltyService = loyaltyService;
        this.auditService = auditService;
        this.wallet = wallet;
    }

    @Scheduled(fixedDelayString = "${app.reservation.expiry-delay-ms:30000}")
    @Transactional
    public void expireReservations() {
        OffsetDateTime now = OffsetDateTime.now();
        List<Reservation> expired =
                reservations.findExpiredForUpdate(List.of("HELD", "PAYMENT_PENDING"), now);
        for (Reservation reservation : expired) {
            reservation.setStatus("EXPIRED");
            reservation.setUpdatedAt(now);
            MatchSeatInventory inventory = reservation.getInventory();
            inventory.setStatus("AVAILABLE");
            inventory.setHoldExpiresAt(null);
            inventory.setUpdatedAt(now);
            reservation.getEntitlement().setStatus("RELEASED");
            reservation.getEntitlement().setUpdatedAt(now);
            if (reservation.getDiscount() != null && reservation.getDiscount().getTicketsReserved() > 0) {
                reservation.getDiscount().setTicketsReserved(reservation.getDiscount().getTicketsReserved() - 1);
            }
            loyaltyService.releaseRedemption(reservation.getId());
            wallet.releaseReservation(reservation.getId());
            auditService.record(reservation.getCustomer().getId(), "RESERVATION_EXPIRED",
                    "RESERVATION", reservation.getId(), "Reservation hold expired", null);
        }
    }
}
