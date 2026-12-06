package com.csit321g1.ana.aura;

import com.csit321g1.ana.aura.service.SecurityRateLimiter;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.concurrent.*;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.*;

class SecurityRateLimiterTest {

    private SecurityRateLimiter limiter;

    private static final Duration WINDOW =
            Duration.ofMinutes(15);

    @BeforeEach
    void setUp() {
        limiter = new SecurityRateLimiter();
    }

    @Test
    void allowsFirstRequest() {

        var result = limiter.check(
                "forgot-password", "client-1", 5, WINDOW
        );

        assertTrue(result.allowed());
        assertEquals(0, result.retryAfterSeconds());
    }

    @Test
    void allowsRequestsWithinLimit() {

        for (int i = 0; i < 5; i++) {

            assertTrue(limiter.check(
                    "forgot-password",
                    "client-1",
                    5,
                    WINDOW
            ).allowed());
        }
    }

    @Test
    void blocksRequestsBeyondLimit() {

        for (int i = 0; i < 5; i++) {
            limiter.check(
                    "forgot-password",
                    "client-1",
                    5,
                    WINDOW
            );
        }

        var result = limiter.check(
                "forgot-password", "client-1", 5, WINDOW
        );

        assertFalse(result.allowed());
    }

    @Test
    void returnsPositiveRetryAfter() {

        limiter.check("reset", "client-1", 1, WINDOW);

        var result = limiter.check(
                "reset", "client-1", 1, WINDOW
        );

        assertFalse(result.allowed());
        assertTrue(result.retryAfterSeconds() > 0);
    }

    @Test
    void separatesDifferentClients() {

        limiter.check("reset", "client-1", 1, WINDOW);

        assertFalse(limiter.check(
                "reset", "client-1", 1, WINDOW
        ).allowed());

        assertTrue(limiter.check(
                "reset", "client-2", 1, WINDOW
        ).allowed());
    }

    @Test
    void separatesDifferentActions() {

        limiter.check(
                "forgot-password", "client-1", 1, WINDOW
        );

        assertTrue(limiter.check(
                "verify-email", "client-1", 1, WINDOW
        ).allowed());
    }

    @Test
    void enforcesVerificationAccountLimit() {

        for (int i = 0; i < 3; i++) {

            assertTrue(limiter.check(
                    "send-verification",
                    "user-1",
                    3,
                    WINDOW
            ).allowed());
        }

        assertFalse(limiter.check(
                "send-verification", "user-1", 3, WINDOW
        ).allowed());
    }

    @Test
    void rejectsZeroLimit() {

        assertThrows(
                IllegalArgumentException.class,
                () -> limiter.check(
                        "reset", "client-1", 0, WINDOW
                )
        );
    }

    @Test
    void rejectsNegativeLimit() {

        assertThrows(
                IllegalArgumentException.class,
                () -> limiter.check(
                        "reset", "client-1", -1, WINDOW
                )
        );
    }

    @Test
    void rejectsZeroDuration() {

        assertThrows(
                IllegalArgumentException.class,
                () -> limiter.check(
                        "reset",
                        "client-1",
                        5,
                        Duration.ZERO
                )
        );
    }

    @Test
    void rejectsNegativeDuration() {

        assertThrows(
                IllegalArgumentException.class,
                () -> limiter.check(
                        "reset",
                        "client-1",
                        5,
                        Duration.ofMinutes(-1)
                )
        );
    }

    @Test
    void allowsRequestsAfterWindowExpires()
            throws InterruptedException {

        Duration shortWindow =
                Duration.ofMillis(100);

        assertTrue(limiter.check(
                "reset", "client-1", 1, shortWindow
        ).allowed());

        Thread.sleep(150);

        assertTrue(limiter.check(
                "reset", "client-1", 1, shortWindow
        ).allowed());
    }

    @Test
    void enforcesLimitDuringConcurrentRequests()
            throws Exception {

        ExecutorService executor =
                Executors.newFixedThreadPool(10);

        try {

            var requests = IntStream.range(0, 20)
                    .mapToObj(i ->
                            (Callable<Boolean>) () ->
                                    limiter.check(
                                            "reset",
                                            "same-client",
                                            5,
                                            WINDOW
                                    ).allowed()
                    )
                    .toList();

            var results = executor.invokeAll(requests);

            int allowed = 0;

            for (Future<Boolean> result : results) {

                if (result.get()) {
                    allowed++;
                }
            }

            assertEquals(5, allowed);

        } finally {
            executor.shutdownNow();
        }
    }
}