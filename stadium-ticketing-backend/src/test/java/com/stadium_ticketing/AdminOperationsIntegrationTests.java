package com.stadium_ticketing;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class AdminOperationsIntegrationTests extends BackendWorkflowTestSupport {
    @Test
    void superAdminCanManageStaffWithoutExposingCredentialsOrGrantingSuperAdminRole() throws Exception {
        String superAdmin = createStaffToken("SUPER_ADMIN");
        String unauthorizedStaff = createStaffToken("TICKETING_MANAGER");
        String suffix = UUID.randomUUID().toString().replace("-", "");
        String staffEmail = "managed-" + suffix + "@example.test";

        MvcResult created = mockMvc.perform(post("/api/v1/admin/staff")
                        .header("Authorization", bearer(superAdmin))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Managed Staff",
                                "email", staffEmail,
                                "phoneNumber", testPhone(),
                                "password", TEST_PASSWORD,
                                "staffRole", "TICKETING_MANAGER"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.staffRole").value("TICKETING_MANAGER"))
                .andExpect(jsonPath("$.passwordHash").doesNotExist())
                .andReturn();
        long staffId = readJson(created).path("id").asLong();

        mockMvc.perform(patch("/api/v1/admin/staff/{id}/role", staffId)
                        .header("Authorization", bearer(unauthorizedStaff))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("staffRole", "FINANCE_OFFICER"))))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/v1/admin/staff/{id}/role", staffId)
                        .header("Authorization", bearer(superAdmin))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("staffRole", "SUPER_ADMIN"))))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(patch("/api/v1/admin/staff/{id}/status", staffId)
                        .header("Authorization", bearer(superAdmin))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "DELETED"))))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(patch("/api/v1/admin/staff/{id}/role", staffId)
                        .header("Authorization", bearer(superAdmin))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("staffRole", "FINANCE_OFFICER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.staffRole").value("FINANCE_OFFICER"))
                .andExpect(jsonPath("$.passwordHash").doesNotExist());

        mockMvc.perform(patch("/api/v1/admin/staff/{id}/status", staffId)
                        .header("Authorization", bearer(superAdmin))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "SUSPENDED"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accountStatus").value("SUSPENDED"));

        mockMvc.perform(patch("/api/v1/admin/staff/{id}/password", staffId)
                        .header("Authorization", bearer(superAdmin))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("newPassword", "reset-password-123"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.passwordHash").doesNotExist());

        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", staffEmail,
                                "password", "reset-password-123"))))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/v1/admin/staff/{id}/status", staffId)
                        .header("Authorization", bearer(superAdmin))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "ACTIVE"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accountStatus").value("ACTIVE"));

        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", staffEmail,
                                "password", "reset-password-123"))))
                .andExpect(status().isOk());
    }

    @Test
    void staffRolesAreRestrictedToTheirAdministrativeCapabilities() throws Exception {
        String stadiumAdmin = createStaffToken("STADIUM_ADMIN");
        String ticketingManager = createStaffToken("TICKETING_MANAGER");
        String financeOfficer = createStaffToken("FINANCE_OFFICER");
        String gateAttendant = createStaffToken("GATE_ATTENDANT");
        String customerSupport = createStaffToken("CUSTOMER_SUPPORT");
        String reportingOfficer = createStaffToken("REPORTING_OFFICER");
        String superAdmin = createStaffToken("SUPER_ADMIN");
        String customer = registerCustomerToken();

        assertRoleEndpoint(stadiumAdmin, "/api/v1/admin/stands", 200);
        assertRoleEndpoint(stadiumAdmin, "/api/v1/admin/reports", 403);
        assertRoleEndpoint(ticketingManager, "/api/v1/admin/matches", 200);
        assertRoleEndpoint(ticketingManager, "/api/v1/admin/payments", 403);
        assertRoleEndpoint(financeOfficer, "/api/v1/admin/payments", 200);
        assertRoleEndpoint(financeOfficer, "/api/v1/admin/stands", 403);
        assertRoleEndpoint(gateAttendant, "/api/v1/gate/scans/recent", 200);
        assertRoleEndpoint(gateAttendant, "/api/v1/admin/customers", 403);
        assertRoleEndpoint(customerSupport, "/api/v1/admin/customers", 200);
        assertRoleEndpoint(customerSupport, "/api/v1/admin/refunds", 403);
        assertRoleEndpoint(reportingOfficer, "/api/v1/admin/reports", 200);
        assertRoleEndpoint(reportingOfficer, "/api/v1/admin/reports/financial", 200);
        assertRoleEndpoint(reportingOfficer, "/api/v1/admin/reports/sales", 200);
        assertRoleEndpoint(reportingOfficer, "/api/v1/admin/reports/attendance", 200);
        assertRoleEndpoint(reportingOfficer, "/api/v1/admin/reports/refunds", 200);
        assertRoleEndpoint(reportingOfficer, "/api/v1/admin/reports/wallets", 403);
        assertRoleEndpoint(financeOfficer, "/api/v1/admin/reports/wallets", 200);
        assertRoleEndpoint(reportingOfficer, "/api/v1/admin/payments", 403);
        assertRoleEndpoint(superAdmin, "/api/v1/admin/staff", 200);
        assertRoleEndpoint(customer, "/api/v1/customers/me", 200);
        assertRoleEndpoint(customer, "/api/v1/admin/reports", 403);
    }

    @Test
    void customerSupportCanListCustomersWithoutASearchTerm() throws Exception {
        String customerSupport = createStaffToken("CUSTOMER_SUPPORT");
        registerCustomerToken();

        MvcResult result = mockMvc.perform(get("/api/v1/admin/customers")
                        .header("Authorization", bearer(customerSupport)))
                .andExpect(status().isOk())
                .andReturn();

        assertTrue(readJson(result).size() > 0);
    }

    @Test
    void customerStatusChangesRevokeOldTokensAndRequireFreshLoginAfterReactivation() throws Exception {
        String email = "status-" + UUID.randomUUID() + "@example.test";
        MvcResult registration = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Status Test Customer",
                                "email", email,
                                "phoneNumber", testPhone(),
                                "password", TEST_PASSWORD))))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode registeredUser = readJson(registration);
        String originalToken = registeredUser.path("accessToken").asText();
        long customerId = registeredUser.path("user").path("id").asLong();
        String adminToken = createStaffToken("SUPER_ADMIN");

        mockMvc.perform(get("/api/v1/customers/me")
                        .header("Authorization", bearer(originalToken)))
                .andExpect(status().isOk());

        mockMvc.perform(patch("/api/v1/admin/customers/{id}/status", customerId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "SUSPENDED"))))
                .andExpect(status().isOk());
        entityManager.flush();
        entityManager.clear();

        mockMvc.perform(get("/api/v1/customers/me")
                        .header("Authorization", bearer(originalToken)))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/v1/admin/customers/{id}/status", customerId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "ACTIVE"))))
                .andExpect(status().isOk());
        entityManager.flush();
        entityManager.clear();

        mockMvc.perform(get("/api/v1/customers/me")
                        .header("Authorization", bearer(originalToken)))
                .andExpect(status().isForbidden());

        String freshToken = login(email);
        mockMvc.perform(get("/api/v1/customers/me")
                        .header("Authorization", bearer(freshToken)))
                .andExpect(status().isOk());
    }

    @Test
    void adminCanInspectLayoutAndChangeSeatAvailability() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        mockMvc.perform(get("/api/v1/admin/stands"))
                .andExpect(status().isForbidden());

        MvcResult standsResult = mockMvc.perform(get("/api/v1/admin/stands")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(8))
                .andReturn();
        long standId = readJson(standsResult).get(0).path("standId").asLong();
        MvcResult sectionsResult = mockMvc.perform(get("/api/v1/admin/sections")
                        .param("standId", Long.toString(standId))
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andReturn();
        long sectionId = readJson(sectionsResult).get(0).path("sectionId").asLong();
        MvcResult seatsResult = mockMvc.perform(get("/api/v1/admin/seats")
                        .param("sectionId", Long.toString(sectionId))
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andReturn();
        int expectedSectionSeats = jdbc.queryForObject("""
                SELECT count(*) FROM seats seat
                JOIN seat_rows row_data ON row_data.row_id = seat.row_id
                WHERE row_data.section_id = ?
                """, Integer.class, sectionId);
        assertEquals(expectedSectionSeats, readJson(seatsResult).size());
        assertTrue(expectedSectionSeats > 0);

        List<Long> availableSeatIds = jdbc.queryForList("""
                SELECT seat.seat_id
                FROM seats seat
                JOIN seat_rows row_data ON row_data.row_id = seat.row_id
                WHERE row_data.section_id = ?
                  AND seat.seat_status = 'ACTIVE'
                  AND NOT EXISTS (
                      SELECT 1
                      FROM match_seat_inventory inventory
                      WHERE inventory.seat_id = seat.seat_id
                        AND inventory.inventory_status IN ('HELD', 'BOOKED')
                  )
                ORDER BY seat.seat_id
                LIMIT 1
                """, Long.class, sectionId);
        assertTrue(!availableSeatIds.isEmpty(),
                "Expected an active seat with no held or booked inventory in section " + sectionId);
        long seatId = availableSeatIds.get(0);
        int activeInventoryCount = jdbc.queryForObject("""
                SELECT count(*)
                FROM match_seat_inventory
                WHERE seat_id = ? AND inventory_status IN ('HELD', 'BOOKED')
                """, Integer.class, seatId);
        assertEquals(0, activeInventoryCount,
                "Selected seat " + seatId + " has HELD or BOOKED inventory in a match");
        mockMvc.perform(patch("/api/v1/admin/seats/{id}/status", seatId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "UNAVAILABLE"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UNAVAILABLE"));
        assertEquals("UNAVAILABLE", jdbc.queryForObject(
                "SELECT seat_status FROM seats WHERE seat_id = ?", String.class, seatId));

        mockMvc.perform(patch("/api/v1/admin/seats/{id}/status", seatId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "ACTIVE"))))
                .andExpect(status().isOk());
        assertEquals("ACTIVE", jdbc.queryForObject(
                "SELECT seat_status FROM seats WHERE seat_id = ?", String.class, seatId));
    }

    @Test
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
    void concurrentReservationAndSeatDisableCannotLeaveAnUnavailableHeldSeat() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        String customerToken = registerCustomerToken();
        long matchId = createPublishedMatch(adminToken);
        Long seatId = jdbc.queryForObject("""
                SELECT seat.seat_id
                FROM seats seat
                JOIN match_seat_inventory inventory
                  ON inventory.seat_id = seat.seat_id AND inventory.match_id = ?
                WHERE seat.seat_status = 'ACTIVE'
                  AND inventory.inventory_status = 'AVAILABLE'
                  AND NOT EXISTS (
                      SELECT 1 FROM match_seat_inventory claimed
                      WHERE claimed.seat_id = seat.seat_id
                        AND claimed.inventory_status IN ('HELD', 'BOOKED')
                  )
                ORDER BY seat.seat_id
                LIMIT 1
                """, Long.class, matchId);

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        try {
            Future<MvcResult> reservation = executor.submit(() -> {
                ready.countDown();
                if (!start.await(5, TimeUnit.SECONDS)) {
                    throw new IllegalStateException("Reservation concurrency test did not start");
                }
                return mockMvc.perform(post("/api/v1/reservations")
                                .header("Authorization", bearer(customerToken))
                                .contentType(APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(
                                        Map.of("matchId", matchId, "seatId", seatId))))
                        .andReturn();
            });
            Future<MvcResult> seatDisable = executor.submit(() -> {
                ready.countDown();
                if (!start.await(5, TimeUnit.SECONDS)) {
                    throw new IllegalStateException("Seat status concurrency test did not start");
                }
                return mockMvc.perform(patch("/api/v1/admin/seats/{id}/status", seatId)
                                .header("Authorization", bearer(adminToken))
                                .contentType(APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of("status", "UNAVAILABLE"))))
                        .andReturn();
            });

            assertTrue(ready.await(5, TimeUnit.SECONDS));
            start.countDown();
            int reservationStatus = reservation.get(15, TimeUnit.SECONDS).getResponse().getStatus();
            int seatDisableStatus = seatDisable.get(15, TimeUnit.SECONDS).getResponse().getStatus();

            if (reservationStatus == 201) {
                assertEquals(409, seatDisableStatus);
                assertEquals("ACTIVE", jdbc.queryForObject(
                        "SELECT seat_status FROM seats WHERE seat_id = ?", String.class, seatId));
                assertEquals("HELD", jdbc.queryForObject("""
                        SELECT inventory_status FROM match_seat_inventory
                        WHERE match_id = ? AND seat_id = ?
                        """, String.class, matchId, seatId));
            } else {
                assertEquals(409, reservationStatus);
                assertEquals(200, seatDisableStatus);
                assertEquals("UNAVAILABLE", jdbc.queryForObject(
                        "SELECT seat_status FROM seats WHERE seat_id = ?", String.class, seatId));
                assertEquals("UNAVAILABLE", jdbc.queryForObject("""
                        SELECT inventory_status FROM match_seat_inventory
                        WHERE match_id = ? AND seat_id = ?
                        """, String.class, matchId, seatId));
            }
        } finally {
            executor.shutdownNow();
            executor.awaitTermination(5, TimeUnit.SECONDS);
        }
    }

    @Test
    void adminCanManageMatchPricingDiscountsLoyaltyAndReports() throws Exception {
        String adminToken = createStaffToken("SUPER_ADMIN");
        long matchId = createPublishedMatch(adminToken);
        long ticketClassId = jdbc.queryForObject(
                "SELECT ticket_class_id FROM ticket_classes WHERE class_name = 'VVIP'",
                Long.class);

        mockMvc.perform(get("/api/v1/matches/{id}", matchId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publicationStatus").value("PUBLISHED"));
        mockMvc.perform(get("/api/v1/stadium"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").exists());
        mockMvc.perform(get("/api/v1/matches/{matchId}/prices", matchId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].price").value(1200.0));

        OffsetDateTime now = OffsetDateTime.now();
        String discountName = "Integration discount " + UUID.randomUUID();
        mockMvc.perform(post("/api/v1/admin/discounts")
                        .header("Authorization", bearer(adminToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.ofEntries(
                                Map.entry("name", discountName),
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
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.value").value(10));
        JsonNode publicDiscounts = readJson(mockMvc.perform(get("/api/v1/discounts"))
                .andExpect(status().isOk()).andReturn());
        assertTrue(java.util.stream.StreamSupport.stream(publicDiscounts.spliterator(), false)
                .anyMatch(discount -> discount.path("name").asText().equals(discountName)));

        mockMvc.perform(put("/api/v1/admin/loyalty/settings")
                        .header("Authorization", bearer(adminToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "pointsPerKes", 1,
                                "kesPerPoint", 1,
                                "minimumRedemptionPoints", 1,
                                "maximumRedemptionPercentage", 100,
                                "maximumRedemptionAmount", 1200,
                                "eligiblePurchaseAmount", 0,
                                "redemptionEnabled", true,
                                "earningEnabled", true))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.earningEnabled").value(true));
        mockMvc.perform(get("/api/v1/admin/reports")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.matches").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));
        mockMvc.perform(get("/api/v1/admin/audit-logs")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(org.hamcrest.Matchers.greaterThan(0)));

        JsonNode matchList = readJson(mockMvc.perform(get("/api/v1/matches"))
                .andExpect(status().isOk()).andReturn());
        assertTrue(java.util.stream.StreamSupport.stream(matchList.spliterator(), false)
                .anyMatch(match -> match.path("id").asLong() == matchId));
    }

    private void assertRoleEndpoint(String token, String path, int expectedStatus) throws Exception {
        mockMvc.perform(get(path).header("Authorization", bearer(token)))
                .andExpect(status().is(expectedStatus));
    }
}
