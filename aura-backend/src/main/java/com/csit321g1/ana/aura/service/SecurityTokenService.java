package com.csit321g1.ana.aura.service;

import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;

@Service
public class SecurityTokenService {

    private static final SecureRandom RANDOM =
            new SecureRandom();

    public String generateToken() {

        byte[] bytes = new byte[32];

        RANDOM.nextBytes(bytes);

        return Base64.getUrlEncoder()
                .withoutPadding()
                .encodeToString(bytes);
    }

    public boolean isValidFormat(String token) {

        return token != null
                && token.matches("[A-Za-z0-9_-]{43}");
    }

    public String hashToken(String token) {

        if (!isValidFormat(token)) {
            throw new IllegalArgumentException(
                    "Invalid security token."
            );
        }

        try {

            MessageDigest digest =
                    MessageDigest.getInstance("SHA-256");

            byte[] hashed = digest.digest(
                    token.getBytes(StandardCharsets.UTF_8)
            );

            return HexFormat.of().formatHex(hashed);

        } catch (NoSuchAlgorithmException exception) {

            throw new IllegalStateException(
                    "Secure token hashing is unavailable.",
                    exception
            );
        }
    }
}