package com.csit321g1.ana.aura.controller;

import com.csit321g1.ana.aura.model.User;
import com.csit321g1.ana.aura.security.SessionCredential;
import com.csit321g1.ana.aura.service.UserService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserService userService;

    private final HttpSessionSecurityContextRepository
            securityContextRepository =
            new HttpSessionSecurityContextRepository();

    public AuthController(UserService userService) {
        this.userService = userService;
    }

    // ==========================================
    // REQUEST DTOs
    // ==========================================

    public record RegistrationRequest(
            String fullName,
            String studentId,
            String email,
            String course,
            String password,
            String role,
            String adviserCode
    ) {}

    public record LoginRequest(
            String identifier,
            String password,
            String role
    ) {}

    public record ProfileRequest(
            String fullName,
            String email,
            String studentId,
            String currentPassword
    ) {}

    public record PasswordRequest(
            String currentPassword,
            String newPassword
    ) {}

    // ==========================================
    // CSRF TOKEN
    // ==========================================

    @GetMapping("/csrf")
    public ResponseEntity<?> csrf(CsrfToken csrfToken) {

        return ResponseEntity.ok(Map.of(
                "token", csrfToken.getToken(),
                "headerName", csrfToken.getHeaderName()
        ));
    }

    // ==========================================
    // REGISTRATION
    // ==========================================

    @PostMapping("/register")
    public ResponseEntity<?> register(
            @RequestBody RegistrationRequest payload,
            @RequestParam(required = false)
            String adviserCode
    ) {

        try {

            String code = payload.adviserCode() != null
                    ? payload.adviserCode()
                    : adviserCode;

            String role = payload.role();

            if (role == null) {
                role = code == null
                        ? "student"
                        : "adviser";
            }

            if (!"student".equals(role)
                    && !"adviser".equals(role)) {

                throw new IllegalArgumentException(
                        "Invalid account type."
                );
            }

            if ("adviser".equals(role)
                    && (code == null || code.isBlank())) {

                throw new IllegalArgumentException(
                        "Instructor registration code is required."
                );
            }

            if ("student".equals(role)
                    && code != null) {

                throw new IllegalArgumentException(
                        "Student registration cannot include an instructor code."
                );
            }

            User input = new User();

            input.setFullName(payload.fullName());
            input.setStudentId(payload.studentId());
            input.setEmail(payload.email());
            input.setCourse(payload.course());
            input.setPassword(payload.password());

            User savedUser = userService.registerStudent(
                    input,
                    code
            );

            return ResponseEntity.ok(savedUser);

        } catch (IllegalArgumentException e) {

            return badRequest(e.getMessage());

        } catch (DataIntegrityViolationException e) {

            return ResponseEntity
                    .status(HttpStatus.CONFLICT)
                    .body(Map.of(
                            "error",
                            "Email or Student ID is already registered."
                    ));
        }
    }

    // ==========================================
    // LOGIN
    // ==========================================

    @PostMapping("/login")
    public ResponseEntity<?> login(
            @RequestBody LoginRequest payload,
            HttpServletRequest request,
            HttpServletResponse response
    ) {

        if (payload.identifier() == null
                || payload.identifier().isBlank()
                || payload.password() == null
                || payload.password().isBlank()) {

            return badRequest(
                    "Identifier and password are required."
            );
        }

        try {

            User user = userService.loginStudent(
                    payload.identifier(),
                    payload.password()
            );

            if (payload.role() != null
                    && !payload.role().equals(user.getRole())) {

                return ResponseEntity
                        .status(HttpStatus.UNAUTHORIZED)
                        .body(Map.of(
                                "error",
                                "Invalid credentials for the selected account type."
                        ));
            }

            request.getSession(true);
            request.changeSessionId();
            SessionCredential.bind(request.getSession(), user);

            Authentication authentication =
                    UsernamePasswordAuthenticationToken
                            .authenticated(
                                    String.valueOf(user.getId()),
                                    null,
                                    List.of(
                                            new SimpleGrantedAuthority(
                                                    "ROLE_USER"
                                            )
                                    )
                            );

            SecurityContext context =
                    SecurityContextHolder.createEmptyContext();

            context.setAuthentication(authentication);

            SecurityContextHolder.setContext(context);

            securityContextRepository.saveContext(
                    context,
                    request,
                    response
            );

            new HttpSessionCsrfTokenRepository()
                    .saveToken(null, request, response);

            return ResponseEntity.ok(user);

        } catch (IllegalArgumentException e) {

            return ResponseEntity
                    .status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of(
                            "error",
                            "Invalid identifier or password."
                    ));
        }
    }

    // ==========================================
    // CURRENT AUTHENTICATED USER
    // ==========================================

    @GetMapping("/me")
    public ResponseEntity<?> getCurrentUser(
            Authentication authentication
    ) {

        try {

            Long userId = authenticatedId(authentication);

            return ResponseEntity.ok(
                    userService.getUserById(userId)
            );

        } catch (IllegalArgumentException e) {

            return ResponseEntity
                    .status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of(
                            "error",
                            "Your session is no longer valid."
                    ));
        }
    }

    // ==========================================
    // UPDATE PROFILE
    // ==========================================

    @PutMapping("/profile")
    public ResponseEntity<?> updateProfile(
            @RequestBody ProfileRequest payload,
            Authentication authentication
    ) {

        try {

            Long userId = authenticatedId(authentication);

            User updatedUser = userService.updateProfile(
                    userId,
                    payload.fullName(),
                    payload.email(),
                    payload.studentId(),
                    payload.currentPassword()
            );

            return ResponseEntity.ok(updatedUser);

        } catch (IllegalArgumentException e) {

            return badRequest(e.getMessage());

        } catch (DataIntegrityViolationException e) {

            return ResponseEntity
                    .status(HttpStatus.CONFLICT)
                    .body(Map.of(
                            "error",
                            "Email or Student ID is already in use."
                    ));
        }
    }

    // ==========================================
    // CHANGE PASSWORD
    // ==========================================

    @PutMapping("/change-password")
    public ResponseEntity<?> changePassword(
            @RequestBody PasswordRequest payload,
            Authentication authentication,
            HttpServletRequest request
    ) {

        try {

            Long userId = authenticatedId(authentication);

            User updatedUser = userService.changePassword(
                    userId,
                    payload.currentPassword(),
                    payload.newPassword()
            );
            SessionCredential.bind(request.getSession(false), updatedUser);

            return ResponseEntity.ok(Map.of(
                    "message",
                    "Password updated successfully"
            ));

        } catch (IllegalArgumentException e) {

            return badRequest(e.getMessage());
        }
    }

    // ==========================================
    // BACKWARD COMPATIBILITY
    // ==========================================

    @GetMapping("/{userId}")
    public ResponseEntity<?> getUserProfile(
            @PathVariable Long userId,
            Authentication authentication
    ) {

        Long authenticatedUserId =
                authenticatedId(authentication);

        if (!authenticatedUserId.equals(userId)) {

            return ResponseEntity
                    .status(HttpStatus.FORBIDDEN)
                    .body(Map.of(
                            "error",
                            "You cannot access another user's profile."
                    ));
        }

        return getCurrentUser(authentication);
    }

    // ==========================================
    // HELPERS
    // ==========================================

    private Long authenticatedId(
            Authentication authentication
    ) {

        if (authentication == null
                || !authentication.isAuthenticated()) {

            throw new IllegalArgumentException(
                    "You must sign in first."
            );
        }

        return Long.valueOf(authentication.getName());
    }

    private ResponseEntity<?> badRequest(String message) {

        return ResponseEntity.badRequest()
                .body(Map.of("error", message));
    }
}
