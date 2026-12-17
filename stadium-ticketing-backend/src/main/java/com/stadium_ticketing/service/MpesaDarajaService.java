package com.stadium_ticketing.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.http.client.SimpleClientHttpRequestFactory;

import java.nio.charset.StandardCharsets;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class MpesaDarajaService {
    private final RestClient restClient;
    private final String baseUrl;
    private final String consumerKey;
    private final String consumerSecret;
    private final String shortcode;
    private final String passkey;
    private final String transactionType;
    private final String callbackUrl;
    private final String initiatorName;
    private final String securityCredential;
    private final String reversalResultUrl;
    private final String reversalTimeoutUrl;
    private final boolean simulationEnabled;
    private final long connectTimeoutMs;
    private final long responseTimeoutMs;
    private volatile CachedAccessToken cachedAccessToken;

    public MpesaDarajaService(
            RestClient.Builder restClientBuilder,
            String baseUrl,
            String consumerKey,
            String consumerSecret,
            String shortcode,
            String passkey,
            String transactionType,
            String callbackUrl,
            String initiatorName,
            String securityCredential,
            String reversalResultUrl,
            String reversalTimeoutUrl,
            boolean simulationEnabled) {
        this.restClient = restClientBuilder.clone().baseUrl(baseUrl).build();
        this.baseUrl = baseUrl;
        this.consumerKey = consumerKey;
        this.consumerSecret = consumerSecret;
        this.shortcode = shortcode;
        this.passkey = passkey;
        this.transactionType = transactionType;
        this.callbackUrl = callbackUrl;
        this.initiatorName = initiatorName;
        this.securityCredential = securityCredential;
        this.reversalResultUrl = reversalResultUrl;
        this.reversalTimeoutUrl = reversalTimeoutUrl;
        this.simulationEnabled = simulationEnabled;
        this.connectTimeoutMs = 5000;
        this.responseTimeoutMs = 30000;
    }

    @Autowired
    public MpesaDarajaService(
            RestClient.Builder restClientBuilder,
            @Value("${mpesa.base-url}") String baseUrl,
            @Value("${mpesa.consumer-key:}") String consumerKey,
            @Value("${mpesa.consumer-secret:}") String consumerSecret,
            @Value("${mpesa.shortcode:}") String shortcode,
            @Value("${mpesa.passkey:}") String passkey,
            @Value("${mpesa.transaction-type}") String transactionType,
            @Value("${mpesa.callback-url}") String callbackUrl,
            @Value("${mpesa.initiator-name:}") String initiatorName,
            @Value("${mpesa.security-credential:}") String securityCredential,
            @Value("${mpesa.reversal-result-url:}") String reversalResultUrl,
            @Value("${mpesa.reversal-timeout-url:}") String reversalTimeoutUrl,
            @Value("${mpesa.simulation-enabled:false}") boolean simulationEnabled,
            @Value("${mpesa.connect-timeout-ms:5000}") long connectTimeoutMs,
            @Value("${mpesa.response-timeout-ms:30000}") long responseTimeoutMs) {
        if (connectTimeoutMs < 1 || responseTimeoutMs < 1
                || connectTimeoutMs > Integer.MAX_VALUE || responseTimeoutMs > Integer.MAX_VALUE) {
            throw new DarajaConfigurationException("Daraja HTTP timeouts must be positive");
        }
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Math.toIntExact(connectTimeoutMs));
        requestFactory.setReadTimeout(Math.toIntExact(responseTimeoutMs));
        this.restClient = restClientBuilder.clone()
                .requestFactory(requestFactory)
                .baseUrl(baseUrl)
                .build();
        this.baseUrl = baseUrl;
        this.consumerKey = consumerKey;
        this.consumerSecret = consumerSecret;
        this.shortcode = shortcode;
        this.passkey = passkey;
        this.transactionType = transactionType;
        this.callbackUrl = callbackUrl;
        this.initiatorName = initiatorName;
        this.securityCredential = securityCredential;
        this.reversalResultUrl = reversalResultUrl;
        this.reversalTimeoutUrl = reversalTimeoutUrl;
        this.simulationEnabled = simulationEnabled;
        this.connectTimeoutMs = connectTimeoutMs;
        this.responseTimeoutMs = responseTimeoutMs;
    }

    public Map<String, Object> initiate(String phone, int amount, String paymentReference) {
        requireCredentials();
        if (phone == null || !phone.matches("^254[17][0-9]{8}$")) {
            throw new IllegalArgumentException("M-Pesa phone number must be a Kenyan mobile number in 254 format");
        }
        if (amount <= 0) {
            throw new IllegalArgumentException("M-Pesa amount must be a positive whole number of KES");
        }
        if (paymentReference == null || paymentReference.isBlank()) {
            throw new IllegalArgumentException("Payment reference is required");
        }
        String timestamp = ZonedDateTime.now(java.time.ZoneId.of("Africa/Nairobi"))
                .format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss"));
        String password = Base64.getEncoder().encodeToString(
                (shortcode + passkey + timestamp).getBytes(StandardCharsets.UTF_8));

        Map<String, Object> request = new LinkedHashMap<>();
        request.put("BusinessShortCode", shortcode);
        request.put("Password", password);
        request.put("Timestamp", timestamp);
        request.put("TransactionType", transactionType);
        request.put("Amount", amount);
        request.put("PartyA", phone);
        request.put("PartyB", shortcode);
        request.put("PhoneNumber", phone);
        request.put("CallBackURL", callbackUrl);
        request.put("AccountReference", paymentReference);
        request.put("TransactionDesc", "Stadium match ticket");

        return restClient.post()
                .uri("/mpesa/stkpush/v1/processrequest")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken())
                .contentType(MediaType.APPLICATION_JSON)
                .body(request)
                .retrieve()
                .body(Map.class);
    }

    public Map<String, Object> query(String checkoutRequestId) {
        requireCredentials();
        if (checkoutRequestId == null || checkoutRequestId.isBlank()) {
            throw new IllegalArgumentException("Daraja checkout request ID is required");
        }
        String timestamp = ZonedDateTime.now(java.time.ZoneId.of("Africa/Nairobi"))
                .format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss"));
        String password = Base64.getEncoder().encodeToString(
                (shortcode + passkey + timestamp).getBytes(StandardCharsets.UTF_8));

        Map<String, Object> request = new LinkedHashMap<>();
        request.put("BusinessShortCode", shortcode);
        request.put("Password", password);
        request.put("Timestamp", timestamp);
        request.put("CheckoutRequestID", checkoutRequestId);

        return restClient.post()
                .uri("/mpesa/stkpushquery/v1/query")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken())
                .contentType(MediaType.APPLICATION_JSON)
                .body(request)
                .retrieve()
                .body(Map.class);
    }

    public Map<String, Object> reverse(String transactionId, int amount, String reference) {
        requireCredentials();
        if (transactionId == null || transactionId.isBlank()) {
            throw new IllegalArgumentException("Daraja transaction ID is required for a reversal");
        }
        if (amount <= 0) {
            throw new IllegalArgumentException("Reversal amount must be a positive whole number of KES");
        }
        if (reference == null || reference.isBlank()) {
            throw new IllegalArgumentException("Refund reference is required");
        }
        if (initiatorName.isBlank() || securityCredential.isBlank()
                || reversalResultUrl.isBlank() || reversalTimeoutUrl.isBlank()) {
            throw new IllegalStateException("Daraja reversal configuration is incomplete");
        }

        Map<String, Object> request = new LinkedHashMap<>();
        request.put("Initiator", initiatorName);
        request.put("SecurityCredential", securityCredential);
        request.put("CommandID", "TransactionReversal");
        request.put("TransactionID", transactionId);
        request.put("Amount", amount);
        request.put("ReceiverParty", shortcode);
        request.put("RecieverIdentifierType", "11");
        request.put("Remarks", "Approved stadium ticket refund");
        request.put("Occasion", reference);
        request.put("QueueTimeOutURL", reversalTimeoutUrl);
        request.put("ResultURL", reversalResultUrl);

        return restClient.post()
                .uri("/mpesa/reversal/v1/request")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken())
                .contentType(MediaType.APPLICATION_JSON)
                .body(request)
                .retrieve()
                .body(Map.class);
    }

    private String accessToken() {
        Instant now = Instant.now();
        CachedAccessToken current = cachedAccessToken;
        if (current != null && current.expiresAt().isAfter(now.plusSeconds(30))) {
            return current.value();
        }
        synchronized (this) {
            now = Instant.now();
            current = cachedAccessToken;
            if (current != null && current.expiresAt().isAfter(now.plusSeconds(30))) {
                return current.value();
            }
            return requestAccessToken(now);
        }
    }

    private String requestAccessToken(Instant requestedAt) {
        String credentials = Base64.getEncoder().encodeToString(
                (consumerKey + ":" + consumerSecret).getBytes(StandardCharsets.UTF_8));
        Map<?, ?> response = restClient.get()
                .uri("/oauth/v1/generate?grant_type=client_credentials")
                .header(HttpHeaders.AUTHORIZATION, "Basic " + credentials)
                .retrieve()
                .body(Map.class);
        if (response == null || response.get("access_token") == null) {
            throw new IllegalStateException("Daraja did not return an access token");
        }
        String value = response.get("access_token").toString();
        long lifetimeSeconds;
        try {
            lifetimeSeconds = Long.parseLong(String.valueOf(response.get("expires_in")));
        } catch (NumberFormatException exception) {
            throw new IllegalStateException("Daraja returned an invalid access token lifetime");
        }
        if (lifetimeSeconds <= 0) {
            throw new IllegalStateException("Daraja returned an invalid access token lifetime");
        }
        cachedAccessToken = new CachedAccessToken(value, requestedAt.plusSeconds(lifetimeSeconds));
        return value;
    }

    private void requireCredentials() {
        if (simulationEnabled) {
            throw new DarajaConfigurationException("Payment simulation is not an implemented payment provider");
        }
        if (consumerKey.isBlank() || consumerSecret.isBlank() || shortcode.isBlank() || passkey.isBlank()) {
            throw new DarajaConfigurationException("Daraja credentials are not configured");
        }
    }

    private record CachedAccessToken(String value, Instant expiresAt) {}

    public static class DarajaConfigurationException extends IllegalStateException {
        public DarajaConfigurationException(String message) {
            super(message);
        }
    }
}
