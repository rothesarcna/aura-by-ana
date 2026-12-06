package com.csit321g1.ana.aura.config;

import jakarta.servlet.http.HttpServletResponse;
import com.csit321g1.ana.aura.repository.UserRepository;
import com.csit321g1.ana.aura.security.SessionCredentialFilter;
import org.springframework.security.web.access.intercept.AuthorizationFilter;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http, UserRepository userRepository
    ) throws Exception {

        http
            .cors(Customizer.withDefaults())
            .addFilterBefore(new SessionCredentialFilter(userRepository), AuthorizationFilter.class)
            .headers(headers -> headers.referrerPolicy(policy -> policy.policy(org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy.NO_REFERRER)))

            .csrf(csrf -> csrf
                .csrfTokenRepository(
                    new HttpSessionCsrfTokenRepository()
                )
            )

            .sessionManagement(session -> session
                .sessionCreationPolicy(
                    SessionCreationPolicy.IF_REQUIRED
                )
            )

            .authorizeHttpRequests(auth -> auth

                .requestMatchers(
                    HttpMethod.OPTIONS,
                    "/**"
                )
                .permitAll()

                // Public authentication endpoints.
                // CSRF protection remains enabled.
                .requestMatchers(
                    HttpMethod.POST,
                    "/api/auth/login",
                    "/api/auth/register",
                    "/api/auth/forgot-password",
                    "/api/auth/reset-password",
                    "/api/auth/verify-email"
                )
                .permitAll()

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/auth/csrf"
                )
                .permitAll()

                // Verification requests require a valid session.
                .requestMatchers(
                    HttpMethod.POST,
                    "/api/auth/send-verification"
                )
                .authenticated()

                // All remaining API endpoints are protected.
                .requestMatchers(
                    "/api/**"
                )
                .authenticated()

                // Frontend SPA routes.
                .requestMatchers(
                    HttpMethod.GET,
                    "/",
                    "/index.html",
                    "/assets/**",
                    "/favicon.ico",
                    "/login",
                    "/register",
                    "/dashboard",
                    "/dashboard/**",
                    "/home",
                    "/home/**",
                    "/projects",
                    "/projects/**",
                    "/account",
                    "/account/**",
                    "/settings",
                    "/help"
                )
                .permitAll()

                .anyRequest()
                .authenticated()
            )

            .formLogin(
                AbstractHttpConfigurer::disable
            )

            .httpBasic(
                AbstractHttpConfigurer::disable
            )

            .exceptionHandling(errors -> errors

                .authenticationEntryPoint(
                    (request, response, exception) ->
                        response.sendError(
                            HttpServletResponse.SC_UNAUTHORIZED
                        )
                )

                .accessDeniedHandler(
                    (request, response, exception) ->
                        response.sendError(
                            HttpServletResponse.SC_FORBIDDEN
                        )
                )
            )

            .logout(logout -> logout

                .logoutUrl("/api/auth/logout")

                .invalidateHttpSession(true)

                .clearAuthentication(true)

                .deleteCookies("JSESSIONID")

                .logoutSuccessHandler(
                    (request, response, authentication) ->
                        response.setStatus(
                            HttpServletResponse.SC_NO_CONTENT
                        )
                )
            );

        return http.build();
    }
}
