package com.stadium_ticketing.service;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.http.HttpMethod.GET;
import static org.springframework.http.HttpMethod.POST;

class MpesaDarajaServiceTests {
    private static final String BASE_URL = "https://daraja.test";
    private static final String CONSUMER_KEY = "test-consumer-key";
    private static final String CONSUMER_SECRET = "test-consumer-secret";

    @Test
    void buildsStkAndQueryRequestsAndReusesTheOAuthToken() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        MpesaDarajaService daraja = service(builder);
        String basicCredentials = java.util.Base64.getEncoder().encodeToString(
                (CONSUMER_KEY + ":" + CONSUMER_SECRET).getBytes(java.nio.charset.StandardCharsets.UTF_8));

        server.expect(requestTo(BASE_URL + "/oauth/v1/generate?grant_type=client_credentials"))
                .andExpect(method(GET))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Basic " + basicCredentials))
                .andRespond(withSuccess(
                        "{\"access_token\":\"mock-token\",\"expires_in\":\"3600\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(BASE_URL + "/mpesa/stkpush/v1/processrequest"))
                .andExpect(method(POST))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer mock-token"))
                .andExpect(jsonPath("$.BusinessShortCode").value("174379"))
                .andExpect(jsonPath("$.Amount").value(1250))
                .andExpect(jsonPath("$.PhoneNumber").value("254712345678"))
                .andExpect(jsonPath("$.AccountReference").value("PAY-123"))
                .andRespond(withSuccess("{\"ResponseCode\":\"0\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(BASE_URL + "/mpesa/stkpushquery/v1/query"))
                .andExpect(method(POST))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer mock-token"))
                .andExpect(jsonPath("$.CheckoutRequestID").value("checkout-123"))
                .andRespond(withSuccess("{\"ResultCode\":\"0\"}", MediaType.APPLICATION_JSON));

        Map<String, Object> stk = daraja.initiate("254712345678", 1250, "PAY-123");
        Map<String, Object> query = daraja.query("checkout-123");

        assertEquals("0", stk.get("ResponseCode"));
        assertEquals("0", query.get("ResultCode"));
        server.verify();
    }

    @Test
    void rejectsInvalidPhoneAndAmountBeforeMakingAnyRequest() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        MpesaDarajaService daraja = service(builder);

        assertThrows(IllegalArgumentException.class,
                () -> daraja.initiate("0712345678", 100, "PAY-123"));
        assertThrows(IllegalArgumentException.class,
                () -> daraja.initiate("254712345678", 0, "PAY-123"));
        server.verify();
    }

    @Test
    void doesNotHideDarajaHttpFailures() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        MpesaDarajaService daraja = service(builder);

        server.expect(requestTo(BASE_URL + "/oauth/v1/generate?grant_type=client_credentials"))
                .andRespond(withServerError());

        assertThrows(org.springframework.web.client.RestClientException.class,
                () -> daraja.initiate("254712345678", 100, "PAY-123"));
        server.verify();
    }

    @Test
    void missingCredentialsFailBeforeOAuthRequest() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        MpesaDarajaService daraja = new MpesaDarajaService(
                builder, BASE_URL, "", "", "174379", "test-passkey",
                "CustomerPayBillOnline", "https://tickets.test/callback",
                "test-initiator", "test-security-credential",
                "https://tickets.test/result", "https://tickets.test/timeout",
                false, 5000, 30000);

        assertThrows(MpesaDarajaService.DarajaConfigurationException.class,
                () -> daraja.initiate("254712345678", 100, "PAY-123"));
        server.verify();
    }

    @Test
    void rejectsInvalidTimeoutConfiguration() {
        RestClient.Builder builder = RestClient.builder();
        assertThrows(MpesaDarajaService.DarajaConfigurationException.class,
                () -> new MpesaDarajaService(
                        builder, BASE_URL, CONSUMER_KEY, CONSUMER_SECRET,
                        "174379", "test-passkey", "CustomerPayBillOnline",
                        "https://tickets.test/callback", "test-initiator",
                        "test-security-credential", "https://tickets.test/result",
                        "https://tickets.test/timeout", false, 0, 30000));
    }

    private MpesaDarajaService service(RestClient.Builder builder) {
        return new MpesaDarajaService(
                builder,
                BASE_URL,
                CONSUMER_KEY,
                CONSUMER_SECRET,
                "174379",
                "test-passkey",
                "CustomerPayBillOnline",
                "https://tickets.test/api/v1/payments/mpesa/callback/mock-token",
                "test-initiator",
                "test-security-credential",
                "https://tickets.test/api/v1/payments/mpesa/reversal-callback/mock-token",
                "https://tickets.test/api/v1/payments/mpesa/reversal-timeout/mock-token",
                false);
    }
}
