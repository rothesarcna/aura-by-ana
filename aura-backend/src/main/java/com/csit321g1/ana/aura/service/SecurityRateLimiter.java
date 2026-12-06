package com.csit321g1.ana.aura.service;

import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

@Service
public class SecurityRateLimiter {

    private static final int MAX_ENTRIES = 20_000;

    private final Map<String, RequestWindow> windows =
            new HashMap<>();

    public record Decision(
            boolean allowed,
            long retryAfterSeconds
    ) {}

    private static final class RequestWindow {

        private int count;

        private final Instant expiresAt;

        private RequestWindow(Instant expiresAt) {
            this.count = 0;
            this.expiresAt = expiresAt;
        }
    }

    public synchronized Decision check(
            String action,
            String identifier,
            int limit,
            Duration duration
    ) {

        if (limit <= 0
                || duration.isZero()
                || duration.isNegative()) {

            throw new IllegalArgumentException(
                    "Invalid rate limit configuration."
            );
        }

        Instant now = Instant.now();

        String key = action + ":" + identifier;

        RequestWindow window = windows.get(key);

        if (window != null
                && !window.expiresAt.isAfter(now)) {

            windows.remove(key);
            window = null;
        }

        if (window == null) {

            if (windows.size() >= MAX_ENTRIES) {

                windows.entrySet().removeIf(entry ->
                        !entry.getValue()
                                .expiresAt.isAfter(now)
                );
            }

            if (windows.size() >= MAX_ENTRIES) {

                return new Decision(false, 60);
            }

            window = new RequestWindow(
                    now.plus(duration)
            );

            windows.put(key, window);
        }

        if (window.count >= limit) {

            long retryAfter = Math.max(
                    1,
                    Duration.between(
                            now,
                            window.expiresAt
                    ).toSeconds() + 1
            );

            return new Decision(
                    false,
                    retryAfter
            );
        }

        window.count++;

        return new Decision(true, 0);
    }
}