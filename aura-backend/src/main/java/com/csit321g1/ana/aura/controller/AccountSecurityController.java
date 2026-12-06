package com.csit321g1.ana.aura.controller;

import com.csit321g1.ana.aura.service.AccountSecurityService;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AccountSecurityController {

    private final AccountSecurityService securityService;

    public AccountSecurityController(
            AccountSecurityService securityService
    ) {
        this.securityService = securityService;
    }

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
            @RequestBody ForgotPasswordRequest payload
    ) {

        try {

            securityService.requestPasswordReset(
                    payload.email()
            );

            // Do not reveal whether an account exists.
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
            @RequestBody ResetPasswordRequest payload
    ) {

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

            securityService.requestEmailVerification(userId);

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
            @RequestBody VerifyEmailRequest payload
    ) {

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
}