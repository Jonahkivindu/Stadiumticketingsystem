package com.stadium_ticketing.dto.response;

import com.stadium_ticketing.entity.TicketScan;

import java.time.OffsetDateTime;

public record TicketScanResponse(
        Long scanId,
        String ticketNumber,
        Long matchId,
        String result,
        OffsetDateTime scannedAt,
        String deviceReference) {
    public static TicketScanResponse from(TicketScan scan) {
        return new TicketScanResponse(
                scan.getId(),
                scan.getTicket() == null ? null : scan.getTicket().getTicketNumber(),
                scan.getMatch() == null ? null : scan.getMatch().getId(),
                scan.getScanResult(),
                scan.getScannedAt(),
                scan.getDeviceReference());
    }
}
