package com.csit321g1.ana.aura.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.net.URI;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
public class TransactionalEmailService {

    private static final Logger log =
            LoggerFactory.getLogger(TransactionalEmailService.class);

    private final RestClient client;

    @Value("${AURA_EMAIL_ENABLED:false}")
    private boolean enabled;

    @Value("${BREVO_API_KEY:}")
    private String apiKey;

    @Value("${AURA_EMAIL_FROM:}")
    private String senderEmail;

    @Value("${AURA_EMAIL_FROM_NAME:AURA Platform}")
    private String senderName;

    @Value("${AURA_PUBLIC_URL:http://localhost:5173}")
    private String publicUrl;

    public TransactionalEmailService() {

        HttpClient httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .build();

        JdkClientHttpRequestFactory factory =
                new JdkClientHttpRequestFactory(httpClient);

        factory.setReadTimeout(Duration.ofSeconds(10));

        this.client = RestClient.builder()
                .baseUrl("https://api.brevo.com/v3")
                .requestFactory(factory)
                .build();
    }

    public boolean isConfigured() {
        return enabled
                && apiKey != null
                && !apiKey.isBlank()
                && senderEmail != null
                && !senderEmail.isBlank();
    }

    public boolean sendPasswordReset(
            String recipient,
            String token
    ) {

        String link = buildLink("reset", token);

        String html = buildTemplate(
                "Reset your password",
                "We received a request to reset your AURA password.",
                "Reset Password",
                link,
                "This link expires in 15 minutes. "
                        + "If you did not request a password reset, "
                        + "you can safely ignore this email."
        );

        return send(
                recipient,
                "AURA - Reset your password",
                html
        );
    }

    public boolean sendEmailVerification(
            String recipient,
            String token
    ) {

        String link = buildLink("verify", token);

        String html = buildTemplate(
                "Verify your email address",
                "Confirm your email address to help secure "
                        + "your AURA account.",
                "Verify Email Address",
                link,
                "This link expires in 24 hours. "
                        + "If you did not request verification, "
                        + "you can safely ignore this email."
        );

        return send(
                recipient,
                "AURA - Verify your email address",
                html
        );
    }

    private boolean send(
            String recipient,
            String subject,
            String html
    ) {

        if (!isConfigured()) {
            log.warn("AURA email service is not configured.");
            return false;
        }

        if (recipient == null || recipient.isBlank()) {
            return false;
        }

        String email = recipient.trim()
                .toLowerCase(Locale.ROOT);

        // Protect demonstration accounts from email delivery.
        if (email.endsWith("@example.com")
                || email.endsWith("@example.org")
                || email.endsWith("@example.net")
                || email.endsWith(".test")
                || email.endsWith(".invalid")
                || email.endsWith(".localhost")) {

            return false;
        }

        Map<String, Object> body = Map.of(
                "sender", Map.of(
                        "name", senderName,
                        "email", senderEmail
                ),
                "to", List.of(
                        Map.of("email", email)
                ),
                "subject", subject,
                "htmlContent", html
        );

        try {

            client.post()
                    .uri("/smtp/email")
                    .header("api-key", apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();

            log.info(
                    "AURA transactional email accepted by provider."
            );

            return true;

        } catch (Exception exception) {

            // Never log API keys, tokens or email contents.
            log.warn(
                    "AURA email delivery request failed: {}",
                    exception.getClass().getSimpleName()
            );

            return false;
        }
    }

    private String buildLink(
            String action,
            String token
    ) {

        if (token == null
                || !token.matches("[A-Za-z0-9_-]{32,128}")) {

            throw new IllegalArgumentException(
                    "Invalid security token format."
            );
        }

        URI base = URI.create(publicUrl.trim());

        boolean local = "localhost".equalsIgnoreCase(base.getHost())
                || "127.0.0.1".equals(base.getHost());

        boolean secure = "https".equalsIgnoreCase(base.getScheme());

        boolean localHttp = local
                && "http".equalsIgnoreCase(base.getScheme());

        if ((!secure && !localHttp)
                || base.getHost() == null
                || base.getUserInfo() != null
                || base.getQuery() != null
                || base.getFragment() != null
                || (base.getPath() != null
                    && !base.getPath().isEmpty()
                    && !"/".equals(base.getPath()))) {

            throw new IllegalStateException(
                    "Invalid AURA public URL configuration."
            );
        }

        return publicUrl.trim()
                .replaceAll("/+$", "")
                + "/login?security="
                + action
                + "&token="
                + token;
    }

    private String buildTemplate(
            String title,
            String description,
            String buttonText,
            String link,
            String footer
    ) {

        String safeLink = link
                .replace("&", "&amp;")
                .replace("\"", "&quot;")
                .replace("<", "&lt;")
                .replace(">", "&gt;");

        return """
            <!DOCTYPE html>
            <html lang="en">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport"
                      content="width=device-width, initial-scale=1.0">
            </head>

            <body style="margin:0;padding:24px;
                         background:#f1f5f9;
                         font-family:Arial,sans-serif;">

                <div style="max-width:560px;margin:auto;
                            background:#ffffff;
                            border-radius:16px;
                            overflow:hidden;
                            border:1px solid #e2e8f0;">

                    <div style="padding:28px;
                                background:#0a5ab3;
                                color:#ffffff;">

                        <h1 style="margin:0;font-size:30px;">
                            AURA
                        </h1>

                        <p style="margin:8px 0 0;font-size:13px;">
                            Academic Updates, Revisions and Actions
                        </p>

                    </div>

                    <div style="height:5px;
                                background:#3db722;">
                    </div>

                    <div style="padding:32px;color:#1e293b;">

                        <p style="color:#0a5ab3;
                                  font-size:12px;
                                  font-weight:bold;">
                            ACCOUNT SECURITY
                        </p>

                        <h2 style="font-size:24px;">
                            %s
                        </h2>

                        <p style="font-size:15px;line-height:1.7;">
                            Hello,
                        </p>

                        <p style="font-size:15px;line-height:1.7;">
                            %s
                        </p>

                        <div style="text-align:center;
                                    margin:30px 0;">

                            <a href="%s"
                               style="display:inline-block;
                                      background:#0a5ab3;
                                      color:#ffffff;
                                      padding:14px 28px;
                                      border-radius:8px;
                                      text-decoration:none;
                                      font-weight:bold;">
                                %s
                            </a>

                        </div>

                        <div style="padding:16px;
                                    background:#f1f5f9;
                                    border-radius:8px;
                                    color:#475569;
                                    font-size:13px;
                                    line-height:1.7;">
                            %s
                        </div>

                        <p style="margin-top:24px;
                                  font-size:13px;
                                  color:#64748b;">
                            If the button does not work,
                            copy this link into your browser:
                        </p>

                        <p style="font-size:12px;
                                  word-break:break-all;
                                  color:#0a5ab3;">
                            %s
                        </p>

                        <p style="margin-top:24px;
                                  font-size:14px;">
                            Thank you,<br>
                            <strong>The AURA Team</strong>
                        </p>

                    </div>

                    <div style="padding:20px;
                                background:#f8fafc;
                                text-align:center;
                                color:#64748b;
                                font-size:12px;">

                        This is an automated account security email.
                        Please do not reply.

                        <p>AURA Platform | Team ANA</p>

                    </div>

                </div>
            </body>
            </html>
            """.formatted(
                title,
                description,
                safeLink,
                buttonText,
                footer,
                safeLink
        );
    }
}