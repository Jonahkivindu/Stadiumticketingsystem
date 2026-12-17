package com.stadium_ticketing.service;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;

@Component
public class LoginRateLimiter {
    private static final int MAX_FAILURES = 10;
    private static final int DEFAULT_CAPACITY = 50000;
    private static final Duration WINDOW = Duration.ofMinutes(15);
    private final int capacity;
    private final LinkedHashMap<String, AttemptWindow> windows = new LinkedHashMap<>(16, 0.75f, true);

    public LoginRateLimiter() {
        this(DEFAULT_CAPACITY);
    }

    LoginRateLimiter(int capacity) {
        if (capacity < 1) {
            throw new IllegalArgumentException("Rate limiter capacity must be positive");
        }
        this.capacity = capacity;
    }

    public synchronized boolean isBlocked(String clientAddress) {
        String key = key(clientAddress);
        AttemptWindow window = windows.get(key);
        if (window == null) {
            return false;
        }
        if (Instant.now().isAfter(window.startedAt.plus(WINDOW))) {
            windows.remove(key);
            return false;
        }
        return window.failures >= MAX_FAILURES;
    }

    public synchronized void recordFailure(String clientAddress) {
        String key = key(clientAddress);
        AttemptWindow window = windows.get(key);
        if (window == null) {
            window = new AttemptWindow(Instant.now());
            windows.put(key, window);
            evictEldestIfOverCapacity();
        } else if (Instant.now().isAfter(window.startedAt.plus(WINDOW))) {
            window.startedAt = Instant.now();
            window.failures = 0;
        }
        window.failures++;
    }

    public synchronized void clear(String clientAddress) {
        windows.remove(key(clientAddress));
    }

    @Scheduled(fixedDelayString = "${app.login-rate-limit-cleanup-ms:300000}")
    public synchronized void removeExpired() {
        Instant cutoff = Instant.now().minus(WINDOW);
        windows.entrySet().removeIf(entry -> {
            return entry.getValue().startedAt.isBefore(cutoff);
        });
    }

    private void evictEldestIfOverCapacity() {
        if (windows.size() <= capacity) {
            return;
        }
        Iterator<Map.Entry<String, AttemptWindow>> iterator = windows.entrySet().iterator();
        iterator.next();
        iterator.remove();
    }

    private String key(String clientAddress) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(String.valueOf(clientAddress).getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }

    private static final class AttemptWindow {
        private Instant startedAt;
        private int failures;

        private AttemptWindow(Instant startedAt) {
            this.startedAt = startedAt;
        }
    }
}
