package com.csit321g1.ana.aura.security;

import com.csit321g1.ana.aura.model.User;

import jakarta.servlet.http.HttpSession;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

public final class SessionCredential {

    private static final String ATTRIBUTE =
            "AURA_SESSION_CREDENTIAL";

    private SessionCredential() {
    }

    public static void bind(
            HttpSession session,
            User user
    ) {
        session.setAttribute(
                ATTRIBUTE,
                fingerprint(user)
        );
    }

    public static boolean matches(
            HttpSession session,
            User user
    ) {
        if (session == null || user == null) {
            return false;
        }

        Object stored = session.getAttribute(ATTRIBUTE);

        if (!(stored instanceof String value)) {
            return false;
        }

        return MessageDigest.isEqual(
                value.getBytes(StandardCharsets.UTF_8),
                fingerprint(user)
                        .getBytes(StandardCharsets.UTF_8)
        );
    }

    private static String fingerprint(User user) {

        if (user.getPassword() == null) {
            throw new IllegalStateException(
                    "Account credentials are unavailable."
            );
        }

        try {
            MessageDigest digest =
                    MessageDigest.getInstance("SHA-256");

            return HexFormat.of().formatHex(
                    digest.digest(
                            user.getPassword().getBytes(
                                    StandardCharsets.UTF_8
                            )
                    )
            );

        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(
                    "Session security is unavailable.",
                    exception
            );
        }
    }
}