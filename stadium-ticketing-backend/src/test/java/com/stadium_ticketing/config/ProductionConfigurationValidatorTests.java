package com.stadium_ticketing.config;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

class ProductionConfigurationValidatorTests {
    private static final String TOKEN = "abcdefghijklmnopqrstuvwxyz123456";

    @Test
    void acceptsExactProductionDarajaHostAndTokenProtectedCallbackUrls() {
        ProductionConfigurationValidator validator = validator(
                "https://api.safaricom.co.ke",
                "https://tickets.example/api/v1/payments/mpesa/callback/" + TOKEN,
                "https://tickets.example/api/v1/payments/mpesa/reversal-callback/" + TOKEN,
                "https://tickets.example/api/v1/payments/mpesa/reversal-timeout/" + TOKEN);

        assertDoesNotThrow(validator::validate);
    }

    @Test
    void rejectsNonSafaricomOrInsecureCallbackConfiguration() {
        ProductionConfigurationValidator sandbox = validator(
                "https://sandbox.safaricom.co.ke",
                "https://tickets.example/api/v1/payments/mpesa/callback/" + TOKEN,
                "https://tickets.example/api/v1/payments/mpesa/reversal-callback/" + TOKEN,
                "https://tickets.example/api/v1/payments/mpesa/reversal-timeout/" + TOKEN);
        ProductionConfigurationValidator invalidDaraja = validator(
                "https://safaricom.co.ke.attacker.example",
                "https://tickets.example/api/v1/payments/mpesa/callback/" + TOKEN,
                "https://tickets.example/api/v1/payments/mpesa/reversal-callback/" + TOKEN,
                "https://tickets.example/api/v1/payments/mpesa/reversal-timeout/" + TOKEN);
        ProductionConfigurationValidator insecureCallback = validator(
                "https://api.safaricom.co.ke",
                "http://tickets.example/api/v1/payments/mpesa/callback/" + TOKEN,
                "https://tickets.example/api/v1/payments/mpesa/reversal-callback/" + TOKEN,
                "https://tickets.example/api/v1/payments/mpesa/reversal-timeout/" + TOKEN);
        ProductionConfigurationValidator insecureDaraja = validator(
                "http://api.safaricom.co.ke",
                "https://tickets.example/api/v1/payments/mpesa/callback/" + TOKEN,
                "https://tickets.example/api/v1/payments/mpesa/reversal-callback/" + TOKEN,
                "https://tickets.example/api/v1/payments/mpesa/reversal-timeout/" + TOKEN);

        assertThrows(IllegalStateException.class, sandbox::validate);
        assertThrows(IllegalStateException.class, invalidDaraja::validate);
        assertThrows(IllegalStateException.class, insecureCallback::validate);
        assertThrows(IllegalStateException.class, insecureDaraja::validate);
    }

    private ProductionConfigurationValidator validator(
            String baseUrl, String callbackUrl, String resultUrl, String timeoutUrl) {
        return new ProductionConfigurationValidator(
                baseUrl,
                callbackUrl,
                TOKEN,
                "mock-consumer-key",
                "mock-consumer-secret",
                "mock-shortcode",
                "mock-passkey",
                "CustomerPayBillOnline",
                "mock-initiator",
                "mock-security-credential",
                resultUrl,
                timeoutUrl);
    }
}
