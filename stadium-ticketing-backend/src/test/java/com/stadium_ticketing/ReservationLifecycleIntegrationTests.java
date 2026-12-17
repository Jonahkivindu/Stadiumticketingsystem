package com.stadium_ticketing;

import com.fasterxml.jackson.databind.JsonNode;
import com.stadium_ticketing.entity.AppUser;
import com.stadium_ticketing.entity.Reservation;
import com.stadium_ticketing.repository.AppUserRepository;
import com.stadium_ticketing.repository.ReservationRepository;
import com.stadium_ticketing.scheduler.ReservationExpiryService;
import com.stadium_ticketing.service.TicketWalletService;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.OffsetDateTime;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class ReservationLifecycleIntegrationTests extends BackendWorkflowTestSupport {
    @Autowired
    private AppUserRepository users;

    @Autowired
    private ReservationRepository reservations;

    @Autowired
    private TicketWalletService wallet;

    @Autowired
    private ReservationExpiryService reservationExpiry;

    @Test
    void reservationHoldsSeatAppliesDiscountAndReleasesSeatOnCancellation() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String firstCustomerToken = registerCustomerToken();
        String secondCustomerToken = registerCustomerToken();
        long matchId = createPublishedMatch(adminToken);
        long seatId = vvipSeatId();
        long ticketClassId = jdbc.queryForObject(
                "SELECT ticket_class_id FROM ticket_classes WHERE class_name = 'VVIP'",
                Long.class);
        OffsetDateTime now = OffsetDateTime.now();

        mockMvc.perform(post("/api/v1/admin/discounts")
                        .header("Authorization", bearer(adminToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.ofEntries(
                                Map.entry("name", "Reservation test discount " + UUID.randomUUID()),
                                Map.entry("type", "PERCENTAGE"),
                                Map.entry("value", 10),
                                Map.entry("maximumDiscountAmount", 200),
                                Map.entry("maximumTickets", 5),
                                Map.entry("startsAt", now.minusMinutes(1).toString()),
                                Map.entry("endsAt", now.plusDays(1).toString()),
                                Map.entry("active", true),
                                Map.entry("allowStacking", false),
                                Map.entry("matchIds", List.of(matchId)),
                                Map.entry("ticketClassIds", List.of(ticketClassId))))))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(firstCustomerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("matchId", matchId, "seatId", seatId))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("HELD"))
                .andExpect(jsonPath("$.discountAmount").value(120.0))
                .andExpect(jsonPath("$.finalPrice").value(1080.0));
        entityManager.flush();
        Long reservationId = jdbc.queryForObject(
                "SELECT reservation_id FROM reservations WHERE match_id = ? AND seat_id = ?",
                Long.class, matchId, seatId);
        assertEquals("HELD", jdbc.queryForObject("""
                SELECT inventory_status FROM match_seat_inventory
                WHERE match_id = ? AND seat_id = ?
                """, String.class, matchId, seatId));

        mockMvc.perform(get("/api/v1/reservations/{id}", reservationId))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/customers/me/reservations")
                        .header("Authorization", bearer(firstCustomerToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));

        MvcResult cancelled = mockMvc.perform(post(
                                "/api/v1/reservations/{id}/cancel", reservationId)
                        .header("Authorization", bearer(firstCustomerToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"))
                .andReturn();
        entityManager.flush();
        JsonNode cancelledResponse = readJson(cancelled);
        assertEquals(reservationId.longValue(), cancelledResponse.path("id").asLong());
        assertEquals("AVAILABLE", jdbc.queryForObject("""
                SELECT inventory_status FROM match_seat_inventory
                WHERE match_id = ? AND seat_id = ?
                """, String.class, matchId, seatId));

        MvcResult secondReservation = mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(secondCustomerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("matchId", matchId, "seatId", seatId))))
                .andExpect(status().isCreated())
                .andReturn();
        long secondReservationId = readJson(secondReservation).path("id").asLong();
        mockMvc.perform(post("/api/v1/reservations/{id}/cancel", secondReservationId)
                        .header("Authorization", bearer(secondCustomerToken)))
                .andExpect(status().isOk());
        entityManager.flush();
        assertEquals(0, jdbc.queryForObject("""
                SELECT tickets_reserved FROM discounts
                WHERE discount_name LIKE 'Reservation test discount %'
                """, Integer.class));
    }

    @Test
    void secondCustomerCannotReserveASeatWhileItIsHeld() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String firstCustomerToken = registerCustomerToken();
        String secondCustomerToken = registerCustomerToken();
        long matchId = createPublishedMatch(adminToken);
        long seatId = vvipSeatId();

        mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(firstCustomerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("matchId", matchId, "seatId", seatId))))
                .andExpect(status().isCreated());
        entityManager.flush();

        mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(secondCustomerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("matchId", matchId, "seatId", seatId))))
                .andExpect(status().isConflict());
    }

    @Test
    void customerCanHoldDifferentSeatsButCannotHoldTheSameSeatTwice() throws Exception {
        String customerToken = registerCustomerToken();
        long matchId = createPublishedMatch(createStaffToken("SUPER_ADMIN"));
        List<Long> seatIds = jdbc.query("""
                SELECT seat.seat_id
                FROM seats seat
                JOIN seat_rows sr ON sr.row_id = seat.row_id
                JOIN sections sec ON sec.section_id = sr.section_id
                JOIN ticket_classes tc ON tc.ticket_class_id = sec.ticket_class_id
                WHERE tc.class_name = 'VVIP' AND seat.seat_status = 'ACTIVE'
                ORDER BY seat.seat_id
                LIMIT 2
                """, (rs, rowNum) -> rs.getLong(1));

        assertEquals(2, seatIds.size());
        for (Long seatId : seatIds) {
            mockMvc.perform(post("/api/v1/reservations")
                            .header("Authorization", bearer(customerToken))
                            .contentType(APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(
                                    Map.of("matchId", matchId, "seatId", seatId))))
                    .andExpect(status().isCreated());
        }
        entityManager.flush();
        assertEquals(2, jdbc.queryForObject("""
                SELECT count(*) FROM reservations
                WHERE match_id = ? AND (seat_id = ? OR seat_id = ?)
                """, Integer.class, matchId, seatIds.get(0), seatIds.get(1)));

        mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("matchId", matchId, "seatId", seatIds.get(0)))))
                .andExpect(status().isConflict());
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void matchStatusControlsDiscoveryInventoryReservationsAndRescheduling() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String customerToken = registerCustomerToken();
        long matchId = createPublishedMatch(adminToken);
        long seatId = vvipSeatId();

        mockMvc.perform(get("/api/v1/matches/{id}/seat-map", matchId))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/matches/{id}/ticket-availability", matchId))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/admin/matches/{id}/complete", matchId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isConflict());
        mockMvc.perform(post("/api/v1/admin/matches/{id}/postpone", matchId)
                        .header("Authorization", bearer(customerToken)))
                .andExpect(status().isForbidden());

        MvcResult heldReservation = mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("matchId", matchId, "seatId", seatId))))
                .andExpect(status().isCreated())
                .andReturn();
        long reservationId = readJson(heldReservation).path("id").asLong();

        mockMvc.perform(post("/api/v1/admin/matches/{id}/postpone", matchId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.matchStatus").value("POSTPONED"));
        flushIfTransactionActive();
        entityManager.clear();

        JsonNode publicMatches = readJson(mockMvc.perform(get("/api/v1/matches"))
                .andExpect(status().isOk()).andReturn());
        assertTrue(java.util.stream.StreamSupport.stream(publicMatches.spliterator(), false)
                .noneMatch(match -> match.path("id").asLong() == matchId));
        mockMvc.perform(get("/api/v1/matches/{id}", matchId))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/matches/{id}/seat-map", matchId))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/matches/{id}/ticket-availability", matchId))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/matches/{id}/prices", matchId))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("matchId", matchId, "seatId", seatId))))
                .andExpect(status().isConflict());
        mockMvc.perform(post("/api/v1/reservations/{id}/checkout", reservationId)
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("phoneNumber", "0712345678"))))
                .andExpect(status().isConflict());

        mockMvc.perform(post("/api/v1/reservations/{id}/cancel", reservationId)
                        .header("Authorization", bearer(customerToken)))
                .andExpect(status().isOk());

        OffsetDateTime now = OffsetDateTime.now();
        mockMvc.perform(put("/api/v1/admin/matches/{id}/reschedule", matchId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "kickoffAt", now.plusDays(5).toString(),
                                "salesOpenAt", now.minusHours(1).toString(),
                                "salesCloseAt", now.plusDays(4).toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.matchStatus").value("SCHEDULED"));
        flushIfTransactionActive();
        entityManager.clear();

        mockMvc.perform(get("/api/v1/matches/{id}/seat-map", matchId))
                .andExpect(status().isOk());
        MvcResult newReservation = mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("matchId", matchId, "seatId", seatId))))
                .andExpect(status().isCreated())
                .andReturn();
        long newReservationId = readJson(newReservation).path("id").asLong();
        mockMvc.perform(post("/api/v1/reservations/{id}/cancel", newReservationId)
                        .header("Authorization", bearer(customerToken)))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/admin/matches/{id}/cancel", matchId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.matchStatus").value("CANCELLED"));
        mockMvc.perform(get("/api/v1/matches/{id}/seat-map", matchId))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/matches/{id}", matchId))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/matches/{id}/prices", matchId))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("matchId", matchId, "seatId", seatId))))
                .andExpect(status().isConflict());
    }

    @Test
    void inventoryAndReservationsStayUnavailableBeforeSalesOpen() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String customerToken = registerCustomerToken();
        long matchId = createPublishedMatch(adminToken);
        OffsetDateTime now = OffsetDateTime.now();

        mockMvc.perform(put("/api/v1/admin/matches/{id}", matchId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Pre-sale integration match",
                                "description", "Sales have not opened",
                                "kickoffAt", now.plusDays(4).toString(),
                                "salesOpenAt", now.plusDays(1).toString(),
                                "salesCloseAt", now.plusDays(3).toString()))))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/matches/{id}/seat-map", matchId))
                .andExpect(status().isConflict());
        mockMvc.perform(get("/api/v1/matches/{id}/ticket-availability", matchId))
                .andExpect(status().isConflict());
        mockMvc.perform(get("/api/v1/matches/{id}/prices", matchId))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("matchId", matchId, "seatId", vvipSeatId()))))
                .andExpect(status().isConflict());
    }

    @Test
    void expiredReservationReleasesItsWalletHoldAndSeat() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String email = "expiry-" + UUID.randomUUID() + "@example.test";
        MvcResult registration = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Expiry Integration Customer",
                                "email", email,
                                "phoneNumber", testPhone(),
                                "password", TEST_PASSWORD))))
                .andExpect(status().isCreated())
                .andReturn();
        String customerToken = readJson(registration).path("accessToken").asText();
        AppUser customer = users.findByEmailIgnoreCase(email).orElseThrow();
        mockMvc.perform(post("/api/v1/admin/wallets/{customerId}/adjustments", customer.getId())
                        .header("Authorization", bearer(adminToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "amount", 1200,
                                "reason", "Expiry hold test",
                                "reference", "EXPIRY-" + UUID.randomUUID()))))
                .andExpect(status().isCreated());

        long matchId = createPublishedMatch(adminToken);
        MvcResult reservationResult = mockMvc.perform(post("/api/v1/reservations")
                        .header("Authorization", bearer(customerToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "matchId", matchId, "seatId", vvipSeatId()))))
                .andExpect(status().isCreated())
                .andReturn();
        long reservationId = readJson(reservationResult).path("id").asLong();
        Reservation reservation = reservations.findById(reservationId).orElseThrow();
        BigDecimal heldAmount = wallet.reserveForCheckout(
                customer, reservation, reservation.getFinalPrice());
        assertEquals(0, heldAmount.compareTo(reservation.getFinalPrice()));

        reservation.setExpiresAt(OffsetDateTime.now().minusSeconds(1));
        reservationExpiry.expireReservations();
        entityManager.flush();

        assertEquals("EXPIRED", jdbc.queryForObject(
                "SELECT reservation_status FROM reservations WHERE reservation_id = ?",
                String.class, reservationId));
        assertEquals("RELEASED", jdbc.queryForObject("""
                SELECT entitlement.entitlement_status
                FROM customer_match_entitlements entitlement
                JOIN reservations reservation
                  ON reservation.entitlement_id = entitlement.entitlement_id
                WHERE reservation.reservation_id = ?
                """, String.class, reservationId));
        assertEquals("AVAILABLE", jdbc.queryForObject("""
                SELECT inventory_status FROM match_seat_inventory
                WHERE match_id = ? AND seat_id = ?
                """, String.class, matchId, vvipSeatId()));
        assertEquals(1, jdbc.queryForObject("""
                SELECT count(*) FROM ticket_wallet_holds
                WHERE reservation_id = ? AND hold_status = 'RELEASED'
                """, Integer.class, reservationId));
        assertEquals(0, jdbc.queryForObject("""
                SELECT COALESCE(SUM(lot.available_amount), 0)
                FROM ticket_wallet_credit_lots lot
                JOIN ticket_wallet_accounts account
                  ON account.wallet_account_id = lot.wallet_account_id
                WHERE account.customer_id = ?
                """, BigDecimal.class, customer.getId()).compareTo(reservation.getFinalPrice()));
        assertEquals(0, jdbc.queryForObject("""
                SELECT COALESCE(SUM(lot.reserved_amount), 0)
                FROM ticket_wallet_credit_lots lot
                JOIN ticket_wallet_accounts account
                  ON account.wallet_account_id = lot.wallet_account_id
                WHERE account.customer_id = ?
                """, BigDecimal.class, customer.getId()).compareTo(BigDecimal.ZERO));
    }

    private void flushIfTransactionActive() {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            entityManager.flush();
        }
    }
}
