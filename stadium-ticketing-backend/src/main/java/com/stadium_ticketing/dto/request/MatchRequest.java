package com.stadium_ticketing.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.OffsetDateTime;

public record MatchRequest(
        @NotBlank @Size(max = 200) String title,
        String description,
        @NotNull OffsetDateTime kickoffAt,
        OffsetDateTime salesOpenAt,
        OffsetDateTime salesCloseAt) {
}
