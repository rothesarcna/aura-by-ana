package com.csit321g1.ana.aura;

import org.junit.jupiter.api.Test;

import com.csit321g1.ana.aura.service.SecurityTokenService;

import java.util.HashSet;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class SecurityTokenServiceTest {

    private final SecurityTokenService service =
            new SecurityTokenService();

    @Test
    void generatesValidSecureToken() {

        String token = service.generateToken();

        assertNotNull(token);
        assertEquals(43, token.length());
        assertTrue(service.isValidFormat(token));
    }

    @Test
    void generatedTokensAreUnique() {

        Set<String> tokens = new HashSet<>();

        for (int i = 0; i < 1000; i++) {
            assertTrue(
                    tokens.add(service.generateToken())
            );
        }

        assertEquals(1000, tokens.size());
    }

    @Test
    void hashesTokenUsingSha256() {

        String token = service.generateToken();

        String hash = service.hashToken(token);

        assertEquals(64, hash.length());
        assertTrue(hash.matches("[a-f0-9]{64}"));
        assertNotEquals(token, hash);
    }

    @Test
    void sameTokenProducesSameHash() {

        String token = service.generateToken();

        assertEquals(
                service.hashToken(token),
                service.hashToken(token)
        );
    }

    @Test
    void differentTokensProduceDifferentHashes() {

        assertNotEquals(
                service.hashToken(service.generateToken()),
                service.hashToken(service.generateToken())
        );
    }

    @Test
    void rejectsNullToken() {

        assertFalse(service.isValidFormat(null));

        assertThrows(
                IllegalArgumentException.class,
                () -> service.hashToken(null)
        );
    }

    @Test
    void rejectsEmptyToken() {

        assertFalse(service.isValidFormat(""));

        assertThrows(
                IllegalArgumentException.class,
                () -> service.hashToken("")
        );
    }

    @Test
    void rejectsMalformedToken() {

        assertFalse(service.isValidFormat("invalid-token"));

        assertThrows(
                IllegalArgumentException.class,
                () -> service.hashToken("invalid-token")
        );
    }

    @Test
    void rejectsTokenWithInvalidCharacters() {

        String invalidToken = "!".repeat(43);

        assertFalse(service.isValidFormat(invalidToken));

        assertThrows(
                IllegalArgumentException.class,
                () -> service.hashToken(invalidToken)
        );
    }
}