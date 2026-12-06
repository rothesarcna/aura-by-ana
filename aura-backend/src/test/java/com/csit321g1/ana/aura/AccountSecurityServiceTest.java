package com.csit321g1.ana.aura;

import com.csit321g1.ana.aura.model.User;
import com.csit321g1.ana.aura.model.AccountSecurityToken;
import com.csit321g1.ana.aura.model.AccountSecurityToken.Purpose;
import com.csit321g1.ana.aura.repository.UserRepository;
import com.csit321g1.ana.aura.repository.AccountSecurityTokenRepository;
import com.csit321g1.ana.aura.service.*;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.time.Instant;
import java.time.Duration;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class AccountSecurityServiceTest {

    private UserRepository users;
    private AccountSecurityTokenRepository tokens;
    private TransactionalEmailService email;
    private SecurityTokenService tokenService;
    private BCryptPasswordEncoder encoder;
    private AccountSecurityService service;

    private User user;

    private static final String EMAIL = "student@example.com";
    private static final String OLD_PASSWORD = "OldPassword123!";
    private static final String NEW_PASSWORD = "NewPassword456!";

    @BeforeEach
    void setUp() {

        users = mock(UserRepository.class);
        tokens = mock(AccountSecurityTokenRepository.class);
        email = mock(TransactionalEmailService.class);

        tokenService = new SecurityTokenService();
        encoder = new BCryptPasswordEncoder(4);

        service = new AccountSecurityService(
                users,
                tokens,
                tokenService,
                email,
                encoder
        );

        user = new User();

        user.setId(1L);
        user.setEmail(EMAIL);
        user.setFullName("Test Student");
        user.setStudentId("TEST-001");
        user.setPassword(encoder.encode(OLD_PASSWORD));

        user.setEmailVerifiedAt(
                Instant.now().minusSeconds(3600)
        );
    }

    private AccountSecurityToken prepareToken(
            String raw,
            Purpose purpose
    ) {

        AccountSecurityToken token =
                new AccountSecurityToken();

        token.setId(1L);
        token.setUser(user);
        token.setEmail(user.getEmail());
        token.setPurpose(purpose);
        token.setTokenHash(tokenService.hashToken(raw));
        token.setCreatedAt(Instant.now().minusSeconds(60));
        token.setExpiresAt(Instant.now().plusSeconds(900));

        when(tokens.findUserIdByToken(
                token.getTokenHash(), purpose
        )).thenReturn(Optional.of(1L));

        when(users.findByIdForUpdate(1L))
                .thenReturn(Optional.of(user));

        when(tokens.findForUpdate(
                token.getTokenHash(), purpose
        )).thenReturn(Optional.of(token));

        return token;
    }

    @Test
    void unknownEmailDoesNotSendReset() {

        when(email.isConfigured()).thenReturn(true);

        when(users.findByEmailForUpdate(EMAIL))
                .thenReturn(Optional.empty());

        assertDoesNotThrow(
                () -> service.requestPasswordReset(EMAIL)
        );

        verify(email, never())
                .sendPasswordReset(anyString(), anyString());

        verifyNoInteractions(tokens);
    }

    @Test
    void unverifiedEmailCannotRequestReset() {

        user.setEmailVerifiedAt(null);

        when(email.isConfigured()).thenReturn(true);

        when(users.findByEmailForUpdate(EMAIL))
                .thenReturn(Optional.of(user));

        service.requestPasswordReset(EMAIL);

        verify(email, never())
                .sendPasswordReset(anyString(), anyString());

        verifyNoInteractions(tokens);
    }

    @Test
    void disabledEmailServiceDoesNotIssueResetToken() {

        when(email.isConfigured()).thenReturn(false);

        service.requestPasswordReset(EMAIL);

        verifyNoInteractions(tokens);
        verifyNoInteractions(users);
    }

    @Test
    void invalidEmailIsRejected() {

        assertThrows(
                IllegalArgumentException.class,
                () -> service.requestPasswordReset("invalid")
        );
    }

    @Test
    void verifiedAccountReceivesHashedResetToken() {

        when(email.isConfigured()).thenReturn(true);

        when(users.findByEmailForUpdate(EMAIL))
                .thenReturn(Optional.of(user));

        when(email.sendPasswordReset(
                eq(EMAIL), anyString()
        )).thenReturn(true);

        service.requestPasswordReset(EMAIL);

        ArgumentCaptor<AccountSecurityToken> tokenCaptor =
                ArgumentCaptor.forClass(
                        AccountSecurityToken.class
                );

        ArgumentCaptor<String> rawCaptor =
                ArgumentCaptor.forClass(String.class);

        verify(tokens).saveAndFlush(tokenCaptor.capture());

        verify(email).sendPasswordReset(
                eq(EMAIL), rawCaptor.capture()
        );

        AccountSecurityToken saved = tokenCaptor.getValue();

        assertEquals(
                Purpose.PASSWORD_RESET,
                saved.getPurpose()
        );

        assertEquals(
                tokenService.hashToken(rawCaptor.getValue()),
                saved.getTokenHash()
        );

        assertNotEquals(
                rawCaptor.getValue(),
                saved.getTokenHash()
        );

        assertEquals(
                Duration.ofMinutes(15),
                Duration.between(
                        saved.getCreatedAt(),
                        saved.getExpiresAt()
                )
        );

        assertNull(saved.getUsedAt());
    }

    @Test
    void resetCooldownPreventsRepeatedEmail() {

        when(email.isConfigured()).thenReturn(true);

        when(users.findByEmailForUpdate(EMAIL))
                .thenReturn(Optional.of(user));

        AccountSecurityToken previous =
                new AccountSecurityToken();

        previous.setCreatedAt(
                Instant.now().minusSeconds(10)
        );

        when(tokens
                .findFirstByUser_IdAndPurposeOrderByCreatedAtDesc(
                        1L, Purpose.PASSWORD_RESET
                ))
                .thenReturn(Optional.of(previous));

        service.requestPasswordReset(EMAIL);

        verify(email, never())
                .sendPasswordReset(anyString(), anyString());

        verify(tokens, never()).saveAndFlush(any());
    }

    @Test
    void failedDeliveryInvalidatesIssuedToken() {

        when(email.isConfigured()).thenReturn(true);

        when(users.findByEmailForUpdate(EMAIL))
                .thenReturn(Optional.of(user));

        when(email.sendPasswordReset(
                eq(EMAIL), anyString()
        )).thenReturn(false);

        service.requestPasswordReset(EMAIL);

        ArgumentCaptor<AccountSecurityToken> captor =
                ArgumentCaptor.forClass(
                        AccountSecurityToken.class
                );

        verify(tokens).save(captor.capture());

        assertNotNull(captor.getValue().getUsedAt());

        assertFalse(
                captor.getValue().isUsable(Instant.now())
        );
    }

    @Test
    void validResetChangesPasswordAndConsumesToken() {

        String raw = tokenService.generateToken();

        AccountSecurityToken token = prepareToken(
                raw, Purpose.PASSWORD_RESET
        );

        service.resetPassword(raw, NEW_PASSWORD);

        assertTrue(
                encoder.matches(
                        NEW_PASSWORD, user.getPassword()
                )
        );

        assertFalse(
                encoder.matches(
                        OLD_PASSWORD, user.getPassword()
                )
        );

        assertNotNull(user.getPasswordChangedAt());
        assertNotNull(token.getUsedAt());

        verify(tokens).invalidateActiveTokens(
                eq(1L),
                eq(Purpose.PASSWORD_RESET),
                any(Instant.class)
        );

        verify(tokens).invalidateActiveTokens(
                eq(1L),
                eq(Purpose.EMAIL_VERIFICATION),
                any(Instant.class)
        );
    }

    @Test
    void expiredResetTokenIsRejected() {

        String raw = tokenService.generateToken();

        AccountSecurityToken token = prepareToken(
                raw, Purpose.PASSWORD_RESET
        );

        token.setExpiresAt(
                Instant.now().minusSeconds(1)
        );

        assertThrows(
                IllegalArgumentException.class,
                () -> service.resetPassword(
                        raw, NEW_PASSWORD
                )
        );

        verify(users, never()).save(any());
    }

    @Test
    void usedResetTokenIsRejected() {

        String raw = tokenService.generateToken();

        AccountSecurityToken token = prepareToken(
                raw, Purpose.PASSWORD_RESET
        );

        token.setUsedAt(Instant.now());

        assertThrows(
                IllegalArgumentException.class,
                () -> service.resetPassword(
                        raw, NEW_PASSWORD
                )
        );

        verify(users, never()).save(any());
    }

    @Test
    void malformedTokenIsRejected() {

        assertThrows(
                IllegalArgumentException.class,
                () -> service.resetPassword(
                        "invalid-token", NEW_PASSWORD
                )
        );

        verifyNoInteractions(tokens);
    }

    @Test
    void tokenForDifferentEmailIsRejected() {

        String raw = tokenService.generateToken();

        AccountSecurityToken token = prepareToken(
                raw, Purpose.PASSWORD_RESET
        );

        token.setEmail("previous@example.com");

        assertThrows(
                IllegalArgumentException.class,
                () -> service.resetPassword(
                        raw, NEW_PASSWORD
                )
        );

        verify(users, never()).save(any());
    }

    @Test
    void tokenIssuedBeforePasswordChangeIsRejected() {

        String raw = tokenService.generateToken();

        prepareToken(raw, Purpose.PASSWORD_RESET);

        user.setPasswordChangedAt(Instant.now());

        assertThrows(
                IllegalArgumentException.class,
                () -> service.resetPassword(
                        raw, NEW_PASSWORD
                )
        );
    }

    @Test
    void samePasswordCannotBeReusedDuringReset() {

        String raw = tokenService.generateToken();

        prepareToken(raw, Purpose.PASSWORD_RESET);

        assertThrows(
                IllegalArgumentException.class,
                () -> service.resetPassword(
                        raw, OLD_PASSWORD
                )
        );
    }

    @Test
    void shortPasswordIsRejected() {

        assertThrows(
                IllegalArgumentException.class,
                () -> service.resetPassword(
                        tokenService.generateToken(),
                        "short"
                )
        );
    }

    @Test
    void oversizedPasswordIsRejected() {

        assertThrows(
                IllegalArgumentException.class,
                () -> service.resetPassword(
                        tokenService.generateToken(),
                        "a".repeat(73)
                )
        );
    }

    @Test
    void unverifiedAccountReceivesVerificationEmail() {

        user.setEmailVerifiedAt(null);

        when(users.findByIdForUpdate(1L))
                .thenReturn(Optional.of(user));

        when(email.isConfigured()).thenReturn(true);

        when(email.sendEmailVerification(
                eq(EMAIL), anyString()
        )).thenReturn(true);

        service.requestEmailVerification(1L);

        ArgumentCaptor<AccountSecurityToken> captor =
                ArgumentCaptor.forClass(
                        AccountSecurityToken.class
                );

        verify(tokens).saveAndFlush(captor.capture());

        assertEquals(
                Purpose.EMAIL_VERIFICATION,
                captor.getValue().getPurpose()
        );

        assertEquals(
                Duration.ofHours(24),
                Duration.between(
                        captor.getValue().getCreatedAt(),
                        captor.getValue().getExpiresAt()
                )
        );

        verify(email).sendEmailVerification(
                eq(EMAIL), anyString()
        );
    }

    @Test
    void verifiedAccountDoesNotReceiveAnotherVerification() {

        when(users.findByIdForUpdate(1L))
                .thenReturn(Optional.of(user));

        service.requestEmailVerification(1L);

        verify(email, never())
                .sendEmailVerification(
                        anyString(), anyString()
                );

        verifyNoInteractions(tokens);
    }

    @Test
    void validVerificationTokenVerifiesAccount() {

        user.setEmailVerifiedAt(null);

        String raw = tokenService.generateToken();

        AccountSecurityToken token = prepareToken(
                raw, Purpose.EMAIL_VERIFICATION
        );

        service.verifyEmail(raw);

        assertTrue(user.isEmailVerified());
        assertNotNull(token.getUsedAt());

        verify(users).save(user);
    }

    @Test
    void expiredVerificationTokenIsRejected() {

        user.setEmailVerifiedAt(null);

        String raw = tokenService.generateToken();

        AccountSecurityToken token = prepareToken(
                raw, Purpose.EMAIL_VERIFICATION
        );

        token.setExpiresAt(
                Instant.now().minusSeconds(1)
        );

        assertThrows(
                IllegalArgumentException.class,
                () -> service.verifyEmail(raw)
        );

        assertFalse(user.isEmailVerified());
    }

    @Test
    void usedVerificationTokenIsRejected() {

        String raw = tokenService.generateToken();

        AccountSecurityToken token = prepareToken(
                raw, Purpose.EMAIL_VERIFICATION
        );

        token.setUsedAt(Instant.now());

        assertThrows(
                IllegalArgumentException.class,
                () -> service.verifyEmail(raw)
        );
    }

    @Test
    void verificationTokenCannotResetPassword() {

        String raw = tokenService.generateToken();

        prepareToken(raw, Purpose.EMAIL_VERIFICATION);

        assertThrows(
                IllegalArgumentException.class,
                () -> service.resetPassword(
                        raw, NEW_PASSWORD
                )
        );
    }

    @Test
    void resetTokenCannotVerifyEmail() {

        String raw = tokenService.generateToken();

        prepareToken(raw, Purpose.PASSWORD_RESET);

        assertThrows(
                IllegalArgumentException.class,
                () -> service.verifyEmail(raw)
        );
    }
}