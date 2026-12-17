package com.stadium_ticketing;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManager;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.OffsetDateTime;
import java.util.Map;
import java.util.UUID;

import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

abstract class BackendWorkflowTestSupport {
    protected static final String TEST_PASSWORD = "Integration-Test-Password-123!";

    @Autowired
    protected MockMvc mockMvc;

    protected final ObjectMapper objectMapper = new ObjectMapper();

    @Autowired
    protected JdbcTemplate jdbc;

    @Autowired
    protected EntityManager entityManager;

    @Autowired
    protected PasswordEncoder passwordEncoder;

    protected String createStaffToken(String role) throws Exception {
        String suffix = UUID.randomUUID().toString().replace("-", "");
        String email = "staff-" + suffix + "@example.test";
        String phone = testPhone();
        jdbc.update("""
                INSERT INTO app_users
                    (full_name, email, phone_number, password_hash, account_type,
                     staff_role, account_status, email_verified)
                VALUES (?, ?, ?, ?, 'STAFF', ?, 'ACTIVE', TRUE)
                """, "Integration Staff", email, phone, passwordEncoder.encode(TEST_PASSWORD), role);
        return login(email);
    }

    protected String registerCustomerToken() throws Exception {
        String suffix = UUID.randomUUID().toString().replace("-", "");
        String email = "customer-" + suffix + "@example.test";
        MvcResult result = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Integration Customer",
                                "email", email,
                                "phoneNumber", testPhone(),
                                "password", TEST_PASSWORD))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString())
                .path("accessToken").asText();
    }

    protected String login(String email) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", TEST_PASSWORD))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString())
                .path("accessToken").asText();
    }

    protected long createPublishedMatch(String adminToken) throws Exception {
        OffsetDateTime now = OffsetDateTime.now();
        String title = "Integration match " + UUID.randomUUID();

        MvcResult matchResult = mockMvc.perform(post("/api/v1/admin/matches")
                        .header("Authorization", bearer(adminToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", title,
                                "description", "Temporary integration test fixture",
                                "kickoffAt", now.plusDays(3).toString(),
                                "salesOpenAt", now.minusHours(1).toString(),
                                "salesCloseAt", now.plusDays(2).toString()))))
                .andExpect(status().isCreated())
                .andReturn();
        long matchId = objectMapper.readTree(matchResult.getResponse().getContentAsString())
                .path("id").asLong();
        long ticketClassId = jdbc.queryForObject(
                "SELECT ticket_class_id FROM ticket_classes WHERE class_name = 'VVIP'",
                Long.class);

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .put("/api/v1/admin/matches/{matchId}/prices", matchId)
                        .header("Authorization", bearer(adminToken))
                        .contentType(APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticketClassId", ticketClassId,
                                "price", 1200.00))))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/admin/matches/{id}/publish", matchId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk());
        return matchId;
    }

    protected long vvipSeatId() {
        return jdbc.queryForObject("""
                SELECT seat.seat_id
                FROM seats seat
                JOIN seat_rows sr ON sr.row_id = seat.row_id
                JOIN sections sec ON sec.section_id = sr.section_id
                JOIN ticket_classes tc ON tc.ticket_class_id = sec.ticket_class_id
                WHERE tc.class_name = 'VVIP' AND seat.seat_status = 'ACTIVE'
                ORDER BY seat.seat_id
                LIMIT 1
                """, Long.class);
    }

    protected JsonNode readJson(MvcResult result) throws Exception {
        return objectMapper.readTree(result.getResponse().getContentAsString());
    }

    protected static String bearer(String token) {
        return "Bearer " + token;
    }

    protected static String testPhone() {
        long number = Math.floorMod(UUID.randomUUID().getLeastSignificantBits(), 100_000_000L);
        return "2547" + String.format("%08d", number);
    }
}
