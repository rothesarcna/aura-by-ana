package com.csit321g1.ana.aura.service;

import com.csit321g1.ana.aura.model.User;
import com.csit321g1.ana.aura.model.AccountSecurityToken;
import com.csit321g1.ana.aura.model.AccountSecurityToken.Purpose;
import com.csit321g1.ana.aura.repository.UserRepository;
import com.csit321g1.ana.aura.repository.AccountSecurityTokenRepository;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;

@Service
@Transactional
public class AccountSecurityService {

    private static final Duration RESET_EXPIRATION =
            Duration.ofMinutes(15);

    private static final Duration VERIFICATION_EXPIRATION =
            Duration.ofHours(24);

    private static final Duration REQUEST_COOLDOWN =
            Duration.ofSeconds(60);

    private static final String INVALID_TOKEN_MESSAGE =
            "This security link is invalid, expired, "
                    + "or has already been used.";

    private final UserRepository userRepository;

    private final AccountSecurityTokenRepository tokenRepository;

    private final SecurityTokenService tokenService;

    private final TransactionalEmailService emailService;

    private final PasswordEncoder passwordEncoder;

    public AccountSecurityService(
            UserRepository userRepository,
            AccountSecurityTokenRepository tokenRepository,
            SecurityTokenService tokenService,
            TransactionalEmailService emailService,
            PasswordEncoder passwordEncoder
    ) {

        this.userRepository = userRepository;
        this.tokenRepository = tokenRepository;
        this.tokenService = tokenService;
        this.emailService = emailService;
        this.passwordEncoder = passwordEncoder;
    }

    // ==========================================
    // FORGOT PASSWORD
    // ==========================================

    public void requestPasswordReset(String email) {

        String normalizedEmail = normalizeEmail(email);

        if (!emailService.isConfigured()) {
            return;
        }

        userRepository.findByEmailForUpdate(normalizedEmail)
                .ifPresent(user -> {

                    // Recovery is allowed only through an
                    // email address whose ownership is verified.
                    if (user.getEmailVerifiedAt() == null) {
                        return;
                    }

                    issueToken(
                            user,
                            Purpose.PASSWORD_RESET,
                            RESET_EXPIRATION
                    );
                });
    }

    // ==========================================
    // RESET PASSWORD
    // ==========================================

    public void resetPassword(
            String rawToken,
            String newPassword
    ) {

        validatePassword(newPassword);

        AccountSecurityToken token = requireValidToken(
                rawToken,
                Purpose.PASSWORD_RESET
        );

        User user = token.getUser();

        if (user.getEmailVerifiedAt() == null) {
            throw invalidToken();
        }

        if (user.getPasswordChangedAt() != null
                && user.getPasswordChangedAt()
                       .isAfter(token.getCreatedAt())) {

            throw invalidToken();
        }

        if (user.getPassword() != null
                && user.getPassword().startsWith("$2")
                && passwordEncoder.matches(
                        newPassword,
                        user.getPassword()
                )) {

            throw new IllegalArgumentException(
                    "New password must differ from your current password."
            );
        }

        Instant now = Instant.now();

        user.setPassword(
                passwordEncoder.encode(newPassword)
        );

        user.setPasswordChangedAt(now);

        userRepository.save(user);

        token.setUsedAt(now);

        tokenRepository.saveAndFlush(token);

        tokenRepository.invalidateActiveTokens(
                user.getId(),
                Purpose.PASSWORD_RESET,
                now
        );

        tokenRepository.invalidateActiveTokens(
                user.getId(),
                Purpose.EMAIL_VERIFICATION,
                now
        );
    }

    // ==========================================
    // REQUEST EMAIL VERIFICATION
    // ==========================================

    public void requestEmailVerification(Long userId) {

        User user = userRepository
                .findByIdForUpdate(userId)
                .orElseThrow(() ->
                        new IllegalArgumentException(
                                "User not found."
                        )
                );

        if (user.getEmailVerifiedAt() != null) {
            return;
        }

        if (!emailService.isConfigured()) {

            throw new IllegalStateException(
                    "Email verification is currently unavailable."
            );
        }

        issueToken(
                user,
                Purpose.EMAIL_VERIFICATION,
                VERIFICATION_EXPIRATION
        );
    }

    // ==========================================
    // VERIFY EMAIL
    // ==========================================

    public void verifyEmail(String rawToken) {

        AccountSecurityToken token = requireValidToken(
                rawToken,
                Purpose.EMAIL_VERIFICATION
        );

        User user = token.getUser();

        Instant now = Instant.now();

        user.setEmailVerifiedAt(now);

        userRepository.save(user);

        token.setUsedAt(now);

        tokenRepository.saveAndFlush(token);

        tokenRepository.invalidateActiveTokens(
                user.getId(),
                Purpose.EMAIL_VERIFICATION,
                now
        );
    }

    // ==========================================
    // ISSUE SECURITY TOKEN
    // ==========================================

    private void issueToken(
            User user,
            Purpose purpose,
            Duration expiration
    ) {

        Instant now = Instant.now();

        boolean cooldownActive = tokenRepository
                .findFirstByUser_IdAndPurposeOrderByCreatedAtDesc(
                        user.getId(),
                        purpose
                )
                .map(previous ->
                        previous.getCreatedAt()
                                .plus(REQUEST_COOLDOWN)
                                .isAfter(now)
                )
                .orElse(false);

        if (cooldownActive) {
            return;
        }

        String rawToken = tokenService.generateToken();

        String tokenHash = tokenService.hashToken(rawToken);

        AccountSecurityToken token =
                new AccountSecurityToken();

        token.setUser(user);
        token.setTokenHash(tokenHash);
        token.setPurpose(purpose);
        token.setEmail(user.getEmail());
        token.setCreatedAt(now);
        token.setExpiresAt(now.plus(expiration));

        tokenRepository.invalidateActiveTokens(
                user.getId(),
                purpose,
                now
        );

        tokenRepository.saveAndFlush(token);

        boolean sent;

        if (purpose == Purpose.PASSWORD_RESET) {

            sent = emailService.sendPasswordReset(
                    user.getEmail(),
                    rawToken
            );

        } else {

            sent = emailService.sendEmailVerification(
                    user.getEmail(),
                    rawToken
            );
        }

        // Failed delivery must not leave a usable token.
        if (!sent) {

            token.setUsedAt(Instant.now());

            tokenRepository.save(token);
        }
    }

    // ==========================================
    // VALIDATE AND LOCK TOKEN
    // ==========================================

    private AccountSecurityToken requireValidToken(
            String rawToken,
            Purpose purpose
    ) {

        if (!tokenService.isValidFormat(rawToken)) {
            throw invalidToken();
        }

        String hash = tokenService.hashToken(rawToken);

        Long userId = tokenRepository
                .findUserIdByToken(hash, purpose)
                .orElseThrow(this::invalidToken);

        User user = userRepository
                .findByIdForUpdate(userId)
                .orElseThrow(this::invalidToken);

        AccountSecurityToken token = tokenRepository
                .findForUpdate(hash, purpose)
                .orElseThrow(this::invalidToken);

        if (!token.isUsable(Instant.now())) {
            throw invalidToken();
        }

        if (!user.getEmail().equalsIgnoreCase(token.getEmail())) {
            throw invalidToken();
        }

        return token;
    }

    // ==========================================
    // VALIDATION HELPERS
    // ==========================================

    private String normalizeEmail(String email) {

        if (email == null || email.isBlank()) {

            throw new IllegalArgumentException(
                    "Email address is required."
            );
        }

        String normalized = email.trim()
                .toLowerCase(Locale.ROOT);

        if (normalized.length() > 255
                || !normalized.matches(
                        "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"
                )) {

            throw new IllegalArgumentException(
                    "Enter a valid email address."
            );
        }

        return normalized;
    }

    private void validatePassword(String password) {

        if (password == null
                || password.isBlank()
                || password.length() < 8) {

            throw new IllegalArgumentException(
                    "Password must be at least 8 characters."
            );
        }

        if (password.getBytes(
                StandardCharsets.UTF_8
        ).length > 72) {

            throw new IllegalArgumentException(
                    "Password must not exceed 72 UTF-8 bytes."
            );
        }
    }

    private IllegalArgumentException invalidToken() {

        return new IllegalArgumentException(
                INVALID_TOKEN_MESSAGE
        );
    }
}