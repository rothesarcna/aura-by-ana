package com.csit321g1.ana.aura;

import com.csit321g1.ana.aura.model.User;
import com.csit321g1.ana.aura.security.SessionCredential;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import static org.junit.jupiter.api.Assertions.*;

class SessionCredentialTest {

    private User user;
    private MockHttpSession session;
    private BCryptPasswordEncoder encoder;

    @BeforeEach
    void setUp() {

        encoder = new BCryptPasswordEncoder(4);

        user = new User();
        user.setId(1L);

        user.setPassword(
                encoder.encode("OriginalPassword123!")
        );

        session = new MockHttpSession();
    }

    @Test
    void boundSessionMatchesCurrentCredentials() {

        SessionCredential.bind(session, user);

        assertTrue(
                SessionCredential.matches(session, user)
        );
    }

    @Test
    void unboundSessionIsRejected() {

        assertFalse(
                SessionCredential.matches(session, user)
        );
    }

    @Test
    void missingSessionIsRejected() {

        assertFalse(
                SessionCredential.matches(null, user)
        );
    }

    @Test
    void missingUserIsRejected() {

        SessionCredential.bind(session, user);

        assertFalse(
                SessionCredential.matches(session, null)
        );
    }

    @Test
    void passwordChangeInvalidatesOldSession() {

        SessionCredential.bind(session, user);

        user.setPassword(
                encoder.encode("NewPassword456!")
        );

        assertFalse(
                SessionCredential.matches(session, user)
        );
    }

    @Test
    void currentSessionCanBeReboundAfterPasswordChange() {

        SessionCredential.bind(session, user);

        user.setPassword(
                encoder.encode("NewPassword456!")
        );

        SessionCredential.bind(session, user);

        assertTrue(
                SessionCredential.matches(session, user)
        );
    }

    @Test
    void passwordChangeInvalidatesOtherSessions() {

        MockHttpSession secondSession =
                new MockHttpSession();

        SessionCredential.bind(session, user);

        SessionCredential.bind(secondSession, user);

        user.setPassword(
                encoder.encode("NewPassword456!")
        );

        SessionCredential.bind(session, user);

        assertTrue(
                SessionCredential.matches(session, user)
        );

        assertFalse(
                SessionCredential.matches(secondSession, user)
        );
    }

    @Test
    void emailChangeDoesNotInvalidatePasswordFingerprint() {

        SessionCredential.bind(session, user);

        user.setEmail("new@example.com");

        assertTrue(
                SessionCredential.matches(session, user)
        );
    }
}