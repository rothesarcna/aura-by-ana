package com.csit321g1.ana.aura.security;

import com.csit321g1.ana.aura.model.User;
import com.csit321g1.ana.aura.repository.UserRepository;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

public class SessionCredentialFilter
        extends OncePerRequestFilter {

    private final UserRepository userRepository;

    public SessionCredentialFilter(
            UserRepository userRepository
    ) {
        this.userRepository = userRepository;
    }

    @Override
    protected boolean shouldNotFilter(
            HttpServletRequest request
    ) {
        String path = request.getRequestURI()
                .substring(request.getContextPath().length());

        return !path.startsWith("/api/")
                || "OPTIONS".equals(request.getMethod())
                || path.equals("/api/auth/login")
                || path.equals("/api/auth/register")
                || path.equals("/api/auth/csrf")
                || path.equals("/api/auth/forgot-password")
                || path.equals("/api/auth/reset-password")
                || path.equals("/api/auth/verify-email")
                || path.equals("/api/auth/logout");
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        Authentication authentication =
                SecurityContextHolder.getContext()
                        .getAuthentication();

        if (authentication == null
                || !authentication.isAuthenticated()
                || authentication instanceof
                        AnonymousAuthenticationToken) {

            filterChain.doFilter(request, response);
            return;
        }

        HttpSession session = request.getSession(false);

        Long userId;

        try {
            userId = Long.valueOf(
                    authentication.getName()
            );
        } catch (NumberFormatException exception) {
            reject(session, response);
            return;
        }

        User user = userRepository.findById(userId)
                .orElse(null);

        if (!SessionCredential.matches(session, user)) {
            reject(session, response);
            return;
        }

        filterChain.doFilter(request, response);
    }

    private void reject(
            HttpSession session,
            HttpServletResponse response
    ) throws IOException {

        SecurityContextHolder.clearContext();

        if (session != null) {
            try {
                session.invalidate();
            } catch (IllegalStateException ignored) {
                // Session was already invalidated.
            }
        }

        response.setStatus(
                HttpServletResponse.SC_UNAUTHORIZED
        );

        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        response.setHeader("Cache-Control", "no-store");

        response.getWriter().write("""
            {
              "error": "Your session has expired. Please sign in again."
            }
            """);
    }
}
