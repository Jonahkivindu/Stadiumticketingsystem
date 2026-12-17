package com.stadium_ticketing.dto.request;

import jakarta.validation.constraints.NotNull;

public record ReservationRequest(
        @NotNull Long matchId,
        @NotNull Long seatId) {
}
