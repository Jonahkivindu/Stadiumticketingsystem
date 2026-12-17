package com.stadium_ticketing.config;

import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.net.URI;

@Component
@Profile("prod")
public class ProductionConfigurationValidator {
    private final String baseUrl;
    private final String callbackUrl;
    private final String callbackToken;
    private final String consumerKey;
    private final String consumerSecret;
    private final String shortcode;
    private final String passkey;
    private final String transactionType;
    private final String initiatorName;
    private final String securityCredential;
    private final String reversalResultUrl;
    private final String reversalTimeoutUrl;

    public ProductionConfigurationValidator(
            @Value("${mpesa.base-url}") String baseUrl,
            @Value("${mpesa.callback-url}") String callbackUrl,
            @Value("${mpesa.callback-token}") String callbackToken,
            @Value("${mpesa.consumer-key}") String consumerKey,
            @Value("${mpesa.consumer-secret}") String consumerSecret,
            @Value("${mpesa.shortcode}") String shortcode,
            @Value("${mpesa.passkey}") String passkey,
            @Value("${mpesa.transaction-type}") String transactionType,
            @Value("${mpesa.initiator-name}") String initiatorName,
            @Value("${mpesa.security-credential}") String securityCredential,
            @Value("${mpesa.reversal-result-url}") String reversalResultUrl,
            @Value("${mpesa.reversal-timeout-url}") String reversalTimeoutUrl) {
        this.baseUrl = baseUrl;
        this.callbackUrl = callbackUrl;
        this.callbackToken = callbackToken;
        this.consumerKey = consumerKey;
        this.consumerSecret = consumerSecret;
        this.shortcode = shortcode;
        this.passkey = passkey;
        this.transactionType = transactionType;
        this.initiatorName = initiatorName;
        this.securityCredential = securityCredential;
        this.reversalResultUrl = reversalResultUrl;
        this.reversalTimeoutUrl = reversalTimeoutUrl;
    }

    @PostConstruct
    void validate() {
        if (callbackToken.length() < 32 || callbackToken.contains("/")) {
            throw new IllegalStateException("MPESA_CALLBACK_TOKEN must be at least 32 characters and contain no slash");
        }
        URI darajaUri = URI.create(baseUrl);
        String darajaHost = darajaUri.getHost() == null ? "" : darajaUri.getHost().toLowerCase();
        if (!"https".equalsIgnoreCase(darajaUri.getScheme()) || darajaUri.getHost() == null
                || !"api.safaricom.co.ke".equals(darajaHost)) {
            throw new IllegalStateException(
                    "MPESA_BASE_URL must use HTTPS and the exact production Daraja hostname");
        }
        requireSecureCallback(callbackUrl, "/api/v1/payments/mpesa/callback/");
        requireSecureCallback(reversalResultUrl, "/api/v1/payments/mpesa/reversal-callback/");
        requireSecureCallback(reversalTimeoutUrl, "/api/v1/payments/mpesa/reversal-timeout/");
        if (consumerKey.isBlank() || consumerSecret.isBlank() || shortcode.isBlank() || passkey.isBlank()
                || transactionType.isBlank() || initiatorName.isBlank() || securityCredential.isBlank()) {
            throw new IllegalStateException("Daraja credentials and transaction configuration must be set for prod");
        }
    }

    private void requireSecureCallback(String url, String requiredPathPrefix) {
        URI uri = URI.create(url);
        if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null
                || uri.getPath() == null
                || !uri.getPath().endsWith(requiredPathPrefix + callbackToken)) {
            throw new IllegalStateException("M-Pesa callback URLs must use HTTPS and include the configured callback token");
        }
    }
}
