package com.csit321g1.ana.aura.controller;

import com.csit321g1.ana.aura.service.AccountSecurityService;
import com.csit321g1.ana.aura.service.SecurityRateLimiter;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AccountSecurityController {

    private static final Duration RATE_WINDOW =
            Duration.ofMinutes(15);

    private final AccountSecurityService securityService;

    private final SecurityRateLimiter rateLimiter;

    public AccountSecurityController(
            AccountSecurityService securityService,
            SecurityRateLimiter rateLimiter
    ) {

        this.securityService = securityService;
        this.rateLimiter = rateLimiter;
    }

    // ==========================================
    // REQUEST DTOs
    // ==========================================

    public record ForgotPasswordRequest(
            String email
    ) {}

    public record ResetPasswordRequest(
            String token,
            String newPassword
    ) {}

    public record VerifyEmailRequest(
            String token
    ) {}

    // ==========================================
    // FORGOT PASSWORD
    // ==========================================

    @PostMapping("/forgot-password")
    public ResponseEntity<?> forgotPassword(
            @RequestBody ForgotPasswordRequest payload,
            HttpServletRequest request
    ) {

        SecurityRateLimiter.Decision decision =
                rateLimiter.check(
                        "forgot-password",
                        clientIdentifier(request),
                        5,
                        RATE_WINDOW
                );

        if (!decision.allowed()) {
            return tooManyRequests(decision);
        }

        try {

            securityService.requestPasswordReset(
                    payload.email()
            );

            return success(
                    "If an eligible account exists for this "
                    + "email address, a password reset link "
                    + "will be sent."
            );

        } catch (IllegalArgumentException exception) {

            return badRequest(exception.getMessage());
        }
    }

    // ==========================================
    // RESET PASSWORD
    // ==========================================

    @PostMapping("/reset-password")
    public ResponseEntity<?> resetPassword(
            @RequestBody ResetPasswordRequest payload,
            HttpServletRequest request
    ) {

        SecurityRateLimiter.Decision decision =
                rateLimiter.check(
                        "reset-password",
                        clientIdentifier(request),
                        10,
                        RATE_WINDOW
                );

        if (!decision.allowed()) {
            return tooManyRequests(decision);
        }

        try {

            securityService.resetPassword(
                    payload.token(),
                    payload.newPassword()
            );

            return success(
                    "Password reset successfully. "
                    + "You can now sign in using your new password."
            );

        } catch (IllegalArgumentException exception) {

            return badRequest(exception.getMessage());
        }
    }

    // ==========================================
    // SEND EMAIL VERIFICATION
    // ==========================================

    @PostMapping("/send-verification")
    public ResponseEntity<?> sendVerification(
            Authentication authentication
    ) {

        if (authentication == null
                || !authentication.isAuthenticated()) {

            return ResponseEntity
                    .status(HttpStatus.UNAUTHORIZED)
                    .cacheControl(CacheControl.noStore())
                    .body(Map.of(
                            "error",
                            "You must sign in first."
                    ));
        }

        try {

            Long userId = Long.valueOf(
                    authentication.getName()
            );

            SecurityRateLimiter.Decision decision =
                    rateLimiter.check(
                            "send-verification",
                            String.valueOf(userId),
                            3,
                            RATE_WINDOW
                    );

            if (!decision.allowed()) {
                return tooManyRequests(decision);
            }

            securityService.requestEmailVerification(
                    userId
            );

            return success(
                    "Verification request processed. "
                    + "Check your inbox if your email is not "
                    + "already verified."
            );

        } catch (IllegalArgumentException exception) {

            return badRequest(exception.getMessage());

        } catch (IllegalStateException exception) {

            return ResponseEntity
                    .status(HttpStatus.SERVICE_UNAVAILABLE)
                    .cacheControl(CacheControl.noStore())
                    .body(Map.of(
                            "error",
                            "Email verification is currently unavailable."
                    ));
        }
    }

    // ==========================================
    // VERIFY EMAIL
    // ==========================================

    @PostMapping("/verify-email")
    public ResponseEntity<?> verifyEmail(
            @RequestBody VerifyEmailRequest payload,
            HttpServletRequest request
    ) {

        SecurityRateLimiter.Decision decision =
                rateLimiter.check(
                        "verify-email",
                        clientIdentifier(request),
                        10,
                        RATE_WINDOW
                );

        if (!decision.allowed()) {
            return tooManyRequests(decision);
        }

        try {

            securityService.verifyEmail(
                    payload.token()
            );

            return success(
                    "Your email address has been verified successfully."
            );

        } catch (IllegalArgumentException exception) {

            return badRequest(exception.getMessage());
        }
    }

    // ==========================================
    // CLIENT IDENTIFICATION
    // ==========================================

    private String clientIdentifier(
            HttpServletRequest request
    ) {

        String address = request.getRemoteAddr();

        return address == null || address.isBlank()
                ? "unknown"
                : address;
    }

    // ==========================================
    // RESPONSE HELPERS
    // ==========================================

    private ResponseEntity<?> success(String message) {

        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(Map.of(
                        "message",
                        message
                ));
    }

    private ResponseEntity<?> badRequest(String message) {

        return ResponseEntity.badRequest()
                .cacheControl(CacheControl.noStore())
                .body(Map.of(
                        "error",
                        message
                ));
    }

    private ResponseEntity<?> tooManyRequests(
            SecurityRateLimiter.Decision decision
    ) {

        return ResponseEntity
                .status(HttpStatus.TOO_MANY_REQUESTS)
                .cacheControl(CacheControl.noStore())
                .header(
                        HttpHeaders.RETRY_AFTER,
                        String.valueOf(
                                decision.retryAfterSeconds()
                        )
                )
                .body(Map.of(
                        "error",
                        "Too many requests. Please try again later.",
                        "retryAfterSeconds",
                        decision.retryAfterSeconds()
                ));
    }
}