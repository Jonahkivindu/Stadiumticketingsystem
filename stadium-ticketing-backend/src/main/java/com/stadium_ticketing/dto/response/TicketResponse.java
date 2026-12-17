package com.stadium_ticketing.dto.response;

import com.stadium_ticketing.entity.Ticket;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

public record TicketResponse(
        Long id,
        String ticketNumber,
        Long matchId,
        String matchTitle,
        OffsetDateTime kickoffAt,
        String stadium,
        String ticketClass,
        String stand,
        String section,
        String row,
        Integer seatNumber,
        String seatCode,
        BigDecimal originalPrice,
        String discountName,
        String discountType,
        BigDecimal discountValue,
        BigDecimal discountAmount,
        BigDecimal finalPrice,
        String status,
        OffsetDateTime issuedAt,
        OffsetDateTime scannedAt,
        String qrToken) {
    public static TicketResponse from(Ticket ticket, String qrToken) {
        var seat = ticket.getSeat();
        var seatRow = seat.getRow();
        var section = seatRow.getSection();
        return new TicketResponse(ticket.getId(), ticket.getTicketNumber(),
                ticket.getMatch().getId(),
                ticket.getMatchTitleSnapshot() == null ? ticket.getMatch().getTitle()
                        : ticket.getMatchTitleSnapshot(),
                ticket.getMatch().getKickoffAt(), ticket.getMatch().getStadium().getName(),
                ticket.getTicketClass().getName(),
                ticket.getStandNameSnapshot() == null ? section.getStand().getName()
                        : ticket.getStandNameSnapshot(),
                ticket.getSectionNameSnapshot() == null ? section.getName()
                        : ticket.getSectionNameSnapshot(),
                ticket.getRowLabelSnapshot() == null ? seatRow.getRowLabel()
                        : ticket.getRowLabelSnapshot(),
                ticket.getSeatNumberSnapshot() == null ? seat.getSeatNumber()
                        : ticket.getSeatNumberSnapshot(),
                ticket.getSeatCodeSnapshot() == null ? seat.getSeatCode()
                        : ticket.getSeatCodeSnapshot(), ticket.getOriginalPrice(),
                ticket.getDiscountNameSnapshot(), ticket.getDiscountTypeSnapshot(),
                ticket.getDiscountValueSnapshot(),
                ticket.getDiscountAmount(), ticket.getFinalPrice(), ticket.getStatus(),
                ticket.getIssuedAt(), ticket.getScannedAt(), qrToken);
    }
}
