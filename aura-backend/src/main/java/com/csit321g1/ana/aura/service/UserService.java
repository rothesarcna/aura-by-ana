package com.csit321g1.ana.aura.service;

import com.csit321g1.ana.aura.model.User;
import com.csit321g1.ana.aura.repository.UserRepository;
import com.csit321g1.ana.aura.repository.AccountSecurityTokenRepository;
import com.csit321g1.ana.aura.model.AccountSecurityToken.Purpose;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Locale;

@Service
@Transactional
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AccountSecurityTokenRepository tokenRepository;

    @Value("${aura.adviser-code:}")
    private String adviserSecret;

    public UserService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            AccountSecurityTokenRepository tokenRepository
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.tokenRepository = tokenRepository;
    }

    // ==========================================
    // REGISTRATION
    // ==========================================

    public User registerStudent(
            User input,
            String adviserCode
    ) {

        String fullName = required(
                input.getFullName(),
                "Full name"
        );

        String studentId = required(
                input.getStudentId(),
                "Student ID"
        );

        String email = validateEmail(input.getEmail());

        String course = required(
                input.getCourse(),
                "Course"
        );

        validatePassword(input.getPassword());

        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new IllegalArgumentException(
                    "An account with this email already exists."
            );
        }

        if (userRepository.existsByStudentIdIgnoreCase(studentId)) {
            throw new IllegalArgumentException(
                    "This Student ID is already registered."
            );
        }

        boolean adviser =
                adviserSecret != null
                && !adviserSecret.isBlank()
                && adviserSecret.equals(adviserCode);

        if (adviserCode != null && !adviser) {
            throw new IllegalArgumentException(
                    "Invalid instructor registration code."
            );
        }

        // Create a new entity using only permitted fields.

        User user = new User();

        user.setFullName(fullName);
        user.setStudentId(studentId);
        user.setEmail(email);
        user.setCourse(course);
        user.setRole(adviser ? "adviser" : "student");

        user.setPassword(
                passwordEncoder.encode(input.getPassword())
        );

        return userRepository.save(user);
    }

    // ==========================================
    // LOGIN
    // ==========================================

    public User loginStudent(
            String identifier,
            String password
    ) {

        if (identifier == null
                || identifier.isBlank()
                || password == null
                || password.isBlank()) {

            throw new IllegalArgumentException(
                    "Identifier and password are required."
            );
        }

        String id = identifier
                .trim()
                .toLowerCase(Locale.ROOT);

        User user = userRepository
                .findLoginForUpdate(id)
                .orElseThrow(() ->
                        new IllegalArgumentException(
                                "Invalid email/Student ID or password."
                        )
                );

        if (!passwordMatches(user, password)) {
            throw new IllegalArgumentException(
                    "Invalid email/Student ID or password."
            );
        }

        return user;
    }

    // ==========================================
    // GET AUTHENTICATED USER
    // ==========================================

    @Transactional(readOnly = true)
    public User getUserById(Long userId) {

        return userRepository.findById(userId)
                .orElseThrow(() ->
                        new IllegalArgumentException(
                                "User not found."
                        )
                );
    }

    // ==========================================
    // UPDATE PROFILE
    // ==========================================

    public User updateProfile(
            Long userId,
            String fullName,
            String email,
            String studentId,
            String currentPassword
    ) {

        User user = lockedUser(userId);

        String cleanName = required(
                fullName,
                "Full name"
        );

        String cleanEmail = validateEmail(email);

        String cleanStudentId = required(
                studentId,
                "Student ID"
        );

        if (userRepository
                .existsByEmailIgnoreCaseAndIdNot(
                        cleanEmail,
                        userId
                )) {

            throw new IllegalArgumentException(
                    "This email is already used by another account."
            );
        }

        if (userRepository
                .existsByStudentIdIgnoreCaseAndIdNot(
                        cleanStudentId,
                        userId
                )) {

            throw new IllegalArgumentException(
                    "This Student ID is already used by another account."
            );
        }

        if (!user.getEmail().equalsIgnoreCase(cleanEmail)) {
            if (!passwordMatches(user, currentPassword)) {
                throw new IllegalArgumentException("Current password is required to change your email.");
            }
            user.setEmailVerifiedAt(null);
            invalidateTokens(userId);
        }
        user.setFullName(cleanName);
        user.setEmail(cleanEmail);
        user.setStudentId(cleanStudentId);

        return userRepository.save(user);
    }

    // ==========================================
    // CHANGE PASSWORD
    // ==========================================

    public User changePassword(
            Long userId,
            String currentPassword,
            String newPassword
    ) {

        User user = lockedUser(userId);

        if (currentPassword == null
                || currentPassword.isBlank()) {

            throw new IllegalArgumentException(
                    "Current password is required."
            );
        }

        validatePassword(newPassword);

        if (!passwordMatches(user, currentPassword)) {
            throw new IllegalArgumentException(
                    "Current password is incorrect."
            );
        }

        if (currentPassword.equals(newPassword)) {
            throw new IllegalArgumentException(
                    "New password must differ from your current password."
            );
        }

        user.setPassword(
                passwordEncoder.encode(newPassword)
        );

        user.setPasswordChangedAt(Instant.now());
        invalidateTokens(userId);
        return userRepository.save(user);
    }

    // ==========================================
    // VALIDATION HELPERS
    // ==========================================

    private User lockedUser(Long id) {
        return userRepository.findByIdForUpdate(id).orElseThrow(() -> new IllegalArgumentException("User not found."));
    }

    private void invalidateTokens(Long id) {
        Instant now = Instant.now();
        for (Purpose purpose : Purpose.values()) {
            tokenRepository.invalidateActiveTokens(id, purpose, now);
        }
    }

    private String required(
            String value,
            String field
    ) {

        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(
                    field + " is required."
            );
        }

        String clean = value.trim();

        if (clean.length() > 255) {
            throw new IllegalArgumentException(
                    field + " must not exceed 255 characters."
            );
        }

        return clean;
    }

    private String validateEmail(String value) {

        String email = required(value, "Email")
                .toLowerCase(Locale.ROOT);

        if (!email.matches(
                "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"
        )) {
            throw new IllegalArgumentException(
                    "Enter a valid email address."
            );
        }

        return email;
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

    // ==========================================
    // PASSWORD VERIFICATION
    // ==========================================

    private boolean passwordMatches(
            User user,
            String raw
    ) {

        String stored = user.getPassword();

        if (stored == null || raw == null) {
            return false;
        }

        if (stored.startsWith("$2")) {
            return passwordEncoder.matches(raw, stored);
        }

        // Temporary compatibility for existing
        // legacy plaintext accounts.

        if (!stored.equals(raw)) {
            return false;
        }

        validateLegacyPasswordLength(raw);

        user.setPassword(
                passwordEncoder.encode(raw)
        );

        userRepository.save(user);

        return true;
    }

    private void validateLegacyPasswordLength(String raw) {

        if (raw.getBytes(
                StandardCharsets.UTF_8
        ).length > 72) {

            throw new IllegalArgumentException(
                    "Password reset is required."
            );
        }
    }
}
