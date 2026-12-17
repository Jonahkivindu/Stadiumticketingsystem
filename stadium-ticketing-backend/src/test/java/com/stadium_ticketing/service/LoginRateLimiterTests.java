package com.stadium_ticketing.service;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class LoginRateLimiterTests {
    @Test
    void blocksRepeatedFailuresAndClearsAfterSuccessfulLogin() {
        LoginRateLimiter limiter = new LoginRateLimiter();
        String key = "127.0.0.1:customer@example.com";

        for (int attempt = 0; attempt < 10; attempt++) {
            limiter.recordFailure(key);
        }

        assertTrue(limiter.isBlocked(key));
        limiter.clear(key);
        assertFalse(limiter.isBlocked(key));
    }

    @Test
    void fullCapacityDoesNotBlockNewKeysAndEvictsLeastRecentlyUsedWindow() {
        LoginRateLimiter limiter = new LoginRateLimiter(2);
        String blockedKey = "blocked";

        for (int attempt = 0; attempt < 10; attempt++) {
            limiter.recordFailure(blockedKey);
        }
        limiter.recordFailure("other");

        assertTrue(limiter.isBlocked(blockedKey));
        limiter.recordFailure("new-key");

        assertTrue(limiter.isBlocked(blockedKey));
        assertFalse(limiter.isBlocked("never-seen"));
        for (int attempt = 0; attempt < 10; attempt++) {
            limiter.recordFailure("new-key");
        }
        assertTrue(limiter.isBlocked("new-key"));
    }
}
