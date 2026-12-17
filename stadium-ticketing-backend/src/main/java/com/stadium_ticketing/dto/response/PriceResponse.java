package com.stadium_ticketing.dto.response;

import com.stadium_ticketing.entity.MatchTicketPrice;

import java.math.BigDecimal;

public record PriceResponse(
        Long matchId,
        Long ticketClassId,
        String ticketClass,
        BigDecimal price,
        String currency) {
    public static PriceResponse from(MatchTicketPrice price) {
        return new PriceResponse(price.getMatch().getId(), price.getTicketClass().getId(),
                price.getTicketClass().getName(), price.getPrice(), price.getCurrency());
    }
}
