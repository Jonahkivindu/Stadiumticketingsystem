package com.stadium_ticketing;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Properties;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DatabaseConfigurationSafetyTests {
    @Test
    void mainConfigurationRequiresExplicitDatasourceAndCredentials() throws IOException {
        Properties properties = loadProperties("src/main/resources/application.properties");

        assertEquals("${DATABASE_URL}", properties.getProperty("spring.datasource.url"));
        assertEquals("${DB_USERNAME}", properties.getProperty("spring.datasource.username"));
        assertEquals("${DB_PASSWORD}", properties.getProperty("spring.datasource.password"));
        assertEquals(1, Files.readAllLines(Path.of("src/main/resources/application.properties"))
                .stream()
                .filter(line -> line.startsWith("spring.datasource.url="))
                .count());

        MockEnvironment environment = new MockEnvironment();
        assertThrows(IllegalArgumentException.class,
                () -> environment.resolveRequiredPlaceholders(properties.getProperty("spring.datasource.url")));
        assertThrows(IllegalArgumentException.class,
                () -> environment.resolveRequiredPlaceholders(properties.getProperty("spring.datasource.username")));
        assertThrows(IllegalArgumentException.class,
                () -> environment.resolveRequiredPlaceholders(properties.getProperty("spring.datasource.password")));
    }

    @Test
    void testConfigurationIsPinnedToTheTestDatabaseAndGuardRejectsOtherDatabases() throws IOException {
        Properties properties = loadProperties("src/test/resources/application.properties");
        String testUrl = "jdbc:postgresql://localhost:5432/stadium_ticketing_test";

        assertEquals(testUrl, properties.getProperty("spring.datasource.url"));
        assertEquals("${DB_USERNAME}", properties.getProperty("spring.datasource.username"));
        assertEquals("${DB_PASSWORD}", properties.getProperty("spring.datasource.password"));

        List.of(
                "jdbc:postgresql://localhost:5432/stadium%20best",
                "jdbc:postgresql://localhost:5432/stadium_ticketing_dev")
                .forEach(url -> {
                    MockEnvironment environment = new MockEnvironment()
                            .withProperty("spring.datasource.url", url);
                    var migration = new TestDatabaseConfiguration()
                            .testDatabaseOnlyMigration(environment);
                    assertThrows(IllegalStateException.class, () -> migration.migrate(null));
                });
    }

    @Test
    void localExampleUsesASeparateDevelopmentDatabase() throws IOException {
        String example = Files.readString(Path.of(".env.example"));

        assertTrue(example.lines().anyMatch(line ->
                line.equals("DATABASE_URL=jdbc:postgresql://localhost:5432/stadium_ticketing_dev")));
    }

    @Test
    void populatedEnvironmentFilesAreIgnoredButTheExampleRemainsTrackable() throws IOException {
        List<String> ignoreRules = Files.readAllLines(Path.of(".gitignore"));

        assertTrue(ignoreRules.contains(".env"));
        assertTrue(ignoreRules.contains(".env.*"));
        assertTrue(ignoreRules.contains("!.env.example"));
    }

    private Properties loadProperties(String file) throws IOException {
        Properties properties = new Properties();
        try (var reader = Files.newBufferedReader(Path.of(file))) {
            properties.load(reader);
        }
        return properties;
    }
}
