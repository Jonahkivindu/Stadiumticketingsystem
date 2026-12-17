package com.stadium_ticketing.dto.request;

import jakarta.validation.constraints.Future;
import jakarta.validation.constraints.NotNull;

import java.time.OffsetDateTime;

public record MatchRescheduleRequest(
        @NotNull @Future OffsetDateTime kickoffAt,
        OffsetDateTime salesOpenAt,
        OffsetDateTime salesCloseAt) {
}
