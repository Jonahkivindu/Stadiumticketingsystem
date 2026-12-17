package com.stadium_ticketing.dto.response;

import com.stadium_ticketing.entity.Discount;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Set;

public record DiscountResponse(
        Long id,
        String name,
        String description,
        String type,
        BigDecimal value,
        BigDecimal maximumDiscountAmount,
        Integer maximumTickets,
        Integer ticketsReserved,
        Integer ticketsSold,
        OffsetDateTime startsAt,
        OffsetDateTime endsAt,
        boolean active,
        boolean allowStacking,
        Set<Long> matchIds,
        Set<Long> ticketClassIds) {
    public static DiscountResponse from(Discount discount) {
        return new DiscountResponse(discount.getId(), discount.getName(), discount.getDescription(),
                discount.getType(), discount.getValue(), discount.getMaximumDiscountAmount(),
                discount.getMaximumTickets(), discount.getTicketsReserved(), discount.getTicketsSold(),
                discount.getStartsAt(), discount.getEndsAt(), discount.isActive(), discount.isAllowStacking(),
                discount.getMatches().stream().map(match -> match.getId()).collect(java.util.stream.Collectors.toSet()),
                discount.getTicketClasses().stream().map(ticketClass -> ticketClass.getId())
                        .collect(java.util.stream.Collectors.toSet()));
    }
}
