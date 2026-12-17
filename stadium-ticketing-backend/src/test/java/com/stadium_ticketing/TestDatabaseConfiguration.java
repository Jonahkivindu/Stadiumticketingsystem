package com.stadium_ticketing;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.flyway.autoconfigure.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;

@Configuration(proxyBeanMethods = false)
class TestDatabaseConfiguration {
    @Bean
    FlywayMigrationStrategy testDatabaseOnlyMigration(Environment environment) {
        return flyway -> {
            verifyTestDatabase(environment);
            flyway.migrate();
        };
    }

    @Bean
    ApplicationRunner testDatabaseOnlyGuard(Environment environment) {
        return (ApplicationArguments arguments) -> verifyTestDatabase(environment);
    }

    private void verifyTestDatabase(Environment environment) {
        String url = environment.getRequiredProperty("spring.datasource.url");
        if (!url.matches("^jdbc:postgresql://[^/]+/stadium_ticketing_test(?:\\?.*)?$")) {
            throw new IllegalStateException(
                    "Database-backed tests may connect only to stadium_ticketing_test");
        }
    }
}
