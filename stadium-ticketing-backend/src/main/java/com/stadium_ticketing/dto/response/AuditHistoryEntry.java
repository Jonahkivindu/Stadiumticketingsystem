package com.stadium_ticketing.dto.response;

import java.time.OffsetDateTime;

public record AuditHistoryEntry(
        Long auditId,
        String action,
        Long actorUserId,
        String description,
        OffsetDateTime createdAt) {
}
