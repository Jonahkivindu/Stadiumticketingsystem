package com.stadium_ticketing.service;

import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.restclient.autoconfigure.RestClientAutoConfiguration;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.web.client.RestClient;

import static org.junit.jupiter.api.Assertions.assertNotNull;

class MpesaDarajaServiceContextTests {
    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withConfiguration(AutoConfigurations.of(RestClientAutoConfiguration.class))
            .withUserConfiguration(MpesaDarajaService.class)
            .withPropertyValues(
                    "mpesa.base-url=https://sandbox.safaricom.co.ke",
                    "mpesa.transaction-type=CustomerPayBillOnline",
                    "mpesa.callback-url=https://example.test/mpesa/callback");

    @Test
    void createsMpesaServiceWithBootConfiguredRestClientBuilder() {
        contextRunner.run(context -> {
            assertNotNull(context.getBean(RestClient.Builder.class));
            assertNotNull(context.getBean(MpesaDarajaService.class));
        });
    }
}
