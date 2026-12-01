package com.csit321g1.ana.aura;

import com.csit321g1.ana.aura.model.User;
import com.csit321g1.ana.aura.repository.UserRepository;
import com.jayway.jsonpath.JsonPath;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;

import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

import static org.springframework.security.test.web.servlet.setup
        .SecurityMockMvcConfigurers.springSecurity;

import static org.springframework.test.web.servlet.request
        .MockMvcRequestBuilders.*;

import static org.springframework.test.web.servlet.result
        .MockMvcResultMatchers.*;

@SpringBootTest
class AuthenticationApiTests {

    private static final String PASSWORD = "SecurePass123!";
    private static final String NEW_PASSWORD = "UpdatedPass456!";

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private UserRepository users;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private MockMvc mvc;

    // ==========================================
    // TEST RECORDS
    // ==========================================

    private record Account(
            long id,
            String fullName,
            String studentId,
            String email
    ) {}

    private record CsrfSession(
            MockHttpSession session,
            String token,
            String headerName
    ) {}

    // ==========================================
    // TEST SETUP
    // ==========================================

    @BeforeEach
    void setUp() {

        mvc = MockMvcBuilders
                .webAppContextSetup(context)
                .apply(springSecurity())
                .build();
    }

    // ==========================================
    // HELPERS
    // ==========================================

    private String unique() {

        return UUID.randomUUID()
                .toString()
                .replace("-", "");
    }

    private String registrationBody(
            String fullName,
            String studentId,
            String email,
            String course,
            String password
    ) {

        return """
                {
                    "fullName": "%s",
                    "studentId": "%s",
                    "email": "%s",
                    "course": "%s",
                    "password": "%s"
                }
                """.formatted(
                fullName,
                studentId,
                email,
                course,
                password
        );
    }

    private String loginBody(
            String identifier,
            String password
    ) {

        return """
                {
                    "identifier": "%s",
                    "password": "%s"
                }
                """.formatted(identifier, password);
    }

    private String profileBody(
            String fullName,
            String studentId,
            String email
    ) {

        return """
                {
                    "fullName": "%s",
                    "studentId": "%s",
                    "email": "%s"
                }
                """.formatted(
                fullName,
                studentId,
                email
        );
    }

    private String passwordBody(
            String currentPassword,
            String newPassword
    ) {

        return """
                {
                    "currentPassword": "%s",
                    "newPassword": "%s"
                }
                """.formatted(
                currentPassword,
                newPassword
        );
    }

    private long readId(MvcResult result)
            throws Exception {

        Number id = JsonPath.read(
                result.getResponse()
                        .getContentAsString(),
                "$.id"
        );

        return id.longValue();
    }

    // ==========================================
    // REAL CSRF TOKEN RETRIEVAL
    // ==========================================

    private CsrfSession csrfSession(
            MockHttpSession existingSession
    ) throws Exception {

        MockHttpServletRequestBuilder request =
                get("/api/auth/csrf");

        if (existingSession != null) {

            request.session(existingSession);
        }

        MvcResult result = mvc.perform(request)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isString())
                .andExpect(jsonPath("$.headerName").isString())
                .andReturn();

        String response = result
                .getResponse()
                .getContentAsString();

        String token = JsonPath.read(
                response,
                "$.token"
        );

        String headerName = JsonPath.read(
                response,
                "$.headerName"
        );

        MockHttpSession session =
                (MockHttpSession) result
                        .getRequest()
                        .getSession(false);

        assertNotNull(session);
        assertNotNull(token);
        assertFalse(token.isBlank());
        assertNotNull(headerName);
        assertFalse(headerName.isBlank());

        return new CsrfSession(
                session,
                token,
                headerName
        );
    }

    private MockHttpServletRequestBuilder secured(
            MockHttpServletRequestBuilder request,
            CsrfSession csrf
    ) {

        return request
                .session(csrf.session())
                .header(
                        csrf.headerName(),
                        csrf.token()
                );
    }

    // ==========================================
    // ACCOUNT CREATION HELPER
    // ==========================================

    private Account registerAccount()
            throws Exception {

        String suffix = unique();

        String fullName = "Security Test Student";
        String studentId = "SEC-" + suffix;
        String email = "security-" + suffix
                + "@school.edu.ph";

        CsrfSession csrf = csrfSession(null);

        MvcResult result = mvc.perform(
                        secured(
                                post("/api/auth/register"),
                                csrf
                        )
                                .contentType(
                                        MediaType.APPLICATION_JSON
                                )
                                .content(
                                        registrationBody(
                                                fullName,
                                                studentId,
                                                email,
                                                "BSIT",
                                                PASSWORD
                                        )
                                )
                )
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.fullName")
                                .value(fullName)
                )
                .andExpect(
                        jsonPath("$.email")
                                .value(email)
                )
                .andExpect(
                        jsonPath("$.role")
                                .value("student")
                )
                .andExpect(
                        jsonPath("$.password")
                                .doesNotExist()
                )
                .andReturn();

        return new Account(
                readId(result),
                fullName,
                studentId,
                email
        );
    }

    // ==========================================
    // LOGIN HELPER
    // ==========================================

    private MockHttpSession login(
            String identifier,
            String password,
            long expectedUserId
    ) throws Exception {

        CsrfSession csrf = csrfSession(null);

        MvcResult result = mvc.perform(
                        secured(
                                post("/api/auth/login"),
                                csrf
                        )
                                .contentType(
                                        MediaType.APPLICATION_JSON
                                )
                                .content(
                                        loginBody(
                                                identifier,
                                                password
                                        )
                                )
                )
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.id")
                                .value(expectedUserId)
                )
                .andExpect(
                        jsonPath("$.password")
                                .doesNotExist()
                )
                .andReturn();

        MockHttpSession session =
                (MockHttpSession) result
                        .getRequest()
                        .getSession(false);

        assertNotNull(session);

        return session;
    }

    private MockHttpSession login(Account account)
            throws Exception {

        return login(
                account.email(),
                PASSWORD,
                account.id()
        );
    }

    private void expectLoginFailure(
            String identifier,
            String password
    ) throws Exception {

        CsrfSession csrf = csrfSession(null);

        mvc.perform(
                        secured(
                                post("/api/auth/login"),
                                csrf
                        )
                                .contentType(
                                        MediaType.APPLICATION_JSON
                                )
                                .content(
                                        loginBody(
                                                identifier,
                                                password
                                        )
                                )
                )
                .andExpect(status().isUnauthorized())
                .andExpect(
                        jsonPath("$.error")
                                .value(
                                        "Invalid identifier or password."
                                )
                );
    }

    // ==========================================
    // TEST 01
    // PASSWORD IS HASHED AND NEVER EXPOSED
    // ==========================================

    @Test
    void registrationHashesPasswordAndHidesIt()
            throws Exception {

        Account account = registerAccount();

        User saved = users.findById(account.id())
                .orElseThrow();

        assertNotNull(saved.getPassword());

        assertNotEquals(
                PASSWORD,
                saved.getPassword()
        );

        assertTrue(
                saved.getPassword().startsWith("$2")
        );

        assertTrue(
                passwordEncoder.matches(
                        PASSWORD,
                        saved.getPassword()
                )
        );

        assertEquals("student", saved.getRole());

        MockHttpSession session = login(account);

        mvc.perform(
                        get("/api/auth/me")
                                .session(session)
                )
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.password")
                                .doesNotExist()
                );
    }

    // ==========================================
    // TEST 02
    // DUPLICATE EMAIL
    // ==========================================

    @Test
    void duplicateEmailIsRejected()
            throws Exception {

        Account account = registerAccount();

        CsrfSession csrf = csrfSession(null);

        mvc.perform(
                        secured(
                                post("/api/auth/register"),
                                csrf
                        )
                                .contentType(
                                        MediaType.APPLICATION_JSON
                                )
                                .content(
                                        registrationBody(
                                                "Duplicate Email",
                                                "SEC-" + unique(),
                                                account.email()
                                                        .toUpperCase(
                                                                java.util.Locale.ROOT
                                                        ),
                                                "BSIT",
                                                PASSWORD
                                        )
                                )
                )
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").isString());
    }

    // ==========================================
    // TEST 03
    // DUPLICATE STUDENT ID
    // ==========================================

    @Test
    void duplicateStudentIdIsRejected()
            throws Exception {

        Account account = registerAccount();

        CsrfSession csrf = csrfSession(null);

        mvc.perform(
                        secured(
                                post("/api/auth/register"),
                                csrf
                        )
                                .contentType(
                                        MediaType.APPLICATION_JSON
                                )
                                .content(
                                        registrationBody(
                                                "Duplicate Student",
                                                account.studentId()
                                                        .toLowerCase(
                                                                java.util.Locale.ROOT
                                                        ),
                                                unique()
                                                        + "@school.edu.ph",
                                                "BSIT",
                                                PASSWORD
                                        )
                                )
                )
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").isString());
    }

    // ==========================================
    // TEST 04
    // REQUIRED REGISTRATION FIELDS
    // ==========================================

    @Test
    void missingRequiredRegistrationFieldsAreRejected()
            throws Exception {

        String suffix = unique();

        String[][] invalidInputs = {

                {
                        "",
                        "SEC-" + suffix,
                        suffix + "@school.edu.ph",
                        "BSIT",
                        PASSWORD
                },

                {
                        "Test Student",
                        "",
                        suffix + "@school.edu.ph",
                        "BSIT",
                        PASSWORD
                },

                {
                        "Test Student",
                        "SEC-" + suffix,
                        "",
                        "BSIT",
                        PASSWORD
                },

                {
                        "Test Student",
                        "SEC-" + suffix,
                        suffix + "@school.edu.ph",
                        "",
                        PASSWORD
                },

                {
                        "Test Student",
                        "SEC-" + suffix,
                        suffix + "@school.edu.ph",
                        "BSIT",
                        ""
                }
        };

        for (String[] input : invalidInputs) {

            CsrfSession csrf = csrfSession(null);

            mvc.perform(
                            secured(
                                    post("/api/auth/register"),
                                    csrf
                            )
                                    .contentType(
                                            MediaType.APPLICATION_JSON
                                    )
                                    .content(
                                            registrationBody(
                                                    input[0],
                                                    input[1],
                                                    input[2],
                                                    input[3],
                                                    input[4]
                                            )
                                    )
                    )
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.error").isString());
        }
    }

    // ==========================================
    // TEST 05
    // INVALID EMAIL
    // ==========================================

    @Test
    void invalidEmailIsRejected()
            throws Exception {

        CsrfSession csrf = csrfSession(null);

        mvc.perform(
                        secured(
                                post("/api/auth/register"),
                                csrf
                        )
                                .contentType(
                                        MediaType.APPLICATION_JSON
                                )
                                .content(
                                        registrationBody(
                                                "Invalid Email",
                                                "SEC-" + unique(),
                                                "not-an-email",
                                                "BSIT",
                                                PASSWORD
                                        )
                                )
                )
                .andExpect(status().isBadRequest())
                .andExpect(
                        jsonPath("$.error")
                                .value(
                                        "Enter a valid email address."
                                )
                );
    }

    // ==========================================
    // TEST 06
    // PASSWORD LENGTH VALIDATION
    // ==========================================

    @Test
    void invalidPasswordLengthsAreRejected()
            throws Exception {

        String[] invalidPasswords = {

                "short",

                "a".repeat(73),

                "\u00E9".repeat(37)
        };

        for (String invalidPassword : invalidPasswords) {

            CsrfSession csrf = csrfSession(null);

            mvc.perform(
                            secured(
                                    post("/api/auth/register"),
                                    csrf
                            )
                                    .contentType(
                                            MediaType.APPLICATION_JSON
                                    )
                                    .content(
                                            registrationBody(
                                                    "Password Test",
                                                    "SEC-" + unique(),
                                                    unique()
                                                            + "@school.edu.ph",
                                                    "BSIT",
                                                    invalidPassword
                                            )
                                    )
                    )
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.error").isString());
        }
    }

    // ==========================================
    // TEST 07
    // CLIENT CANNOT ASSIGN ADVISER ROLE
    // ==========================================

    @Test
    void registrationCannotAssignRoleThroughRequestBody()
            throws Exception {

        String suffix = unique();

        String body = """
                {
                    "fullName": "Role Test",
                    "studentId": "SEC-%s",
                    "email": "%s@school.edu.ph",
                    "course": "BSIT",
                    "password": "%s",
                    "role": "adviser"
                }
                """.formatted(
                suffix,
                suffix,
                PASSWORD
        );

        CsrfSession csrf = csrfSession(null);

        MvcResult result = mvc.perform(
                        secured(
                                post("/api/auth/register"),
                                csrf
                        )
                                .contentType(
                                        MediaType.APPLICATION_JSON
                                )
                                .content(body)
                )
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.role")
                                .value("student")
                )
                .andReturn();

        User saved = users.findById(readId(result))
                .orElseThrow();

        assertEquals("student", saved.getRole());
    }

    // ==========================================
    // TEST 08
    // LOGIN USING EMAIL
    // ==========================================

    @Test
    void loginAcceptsCaseInsensitiveEmail()
            throws Exception {

        Account account = registerAccount();

        MockHttpSession session = login(
                account.email()
                        .toUpperCase(
                                java.util.Locale.ROOT
                        ),
                PASSWORD,
                account.id()
        );

        mvc.perform(
                        get("/api/auth/me")
                                .session(session)
                )
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.id")
                                .value(account.id())
                );
    }

    // ==========================================
    // TEST 09
    // LOGIN USING STUDENT ID
    // ==========================================

    @Test
    void loginAcceptsCaseInsensitiveStudentId()
            throws Exception {

        Account account = registerAccount();

        login(
                account.studentId()
                        .toLowerCase(
                                java.util.Locale.ROOT
                        ),
                PASSWORD,
                account.id()
        );
    }

    // ==========================================
    // TEST 10
    // INVALID CREDENTIALS
    // ==========================================

    @Test
    void invalidCredentialsAreRejected()
            throws Exception {

        Account account = registerAccount();

        expectLoginFailure(
                account.email(),
                "IncorrectPassword123!"
        );

        expectLoginFailure(
                unique() + "@school.edu.ph",
                PASSWORD
        );
    }

    // ==========================================
    // TEST 11
    // SESSION FIXATION PROTECTION
    // ==========================================

    @Test
    void successfulLoginRotatesSessionId()
            throws Exception {

        Account account = registerAccount();

        CsrfSession csrf = csrfSession(null);

        String originalSessionId =
                csrf.session().getId();

        MvcResult result = mvc.perform(
                        secured(
                                post("/api/auth/login"),
                                csrf
                        )
                                .contentType(
                                        MediaType.APPLICATION_JSON
                                )
                                .content(
                                        loginBody(
                                                account.email(),
                                                PASSWORD
                                        )
                                )
                )
                .andExpect(status().isOk())
                .andReturn();

        MockHttpSession authenticatedSession =
                (MockHttpSession) result
                        .getRequest()
                        .getSession(false);

        assertNotNull(authenticatedSession);

        assertNotEquals(
                originalSessionId,
                authenticatedSession.getId()
        );

        mvc.perform(
                        get("/api/auth/me")
                                .session(authenticatedSession)
                )
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.id")
                                .value(account.id())
                );
    }

    // ==========================================
    // TEST 12
    // AUTHENTICATION REQUIRED
    // ==========================================

    @Test
    void protectedEndpointsRequireAuthentication()
            throws Exception {

        mvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized());

        mvc.perform(get("/api/projects"))
                .andExpect(status().isUnauthorized());

        CsrfSession csrf = csrfSession(null);

        mvc.perform(
                        secured(
                                put("/api/auth/profile"),
                                csrf
                        )
                                .contentType(
                                        MediaType.APPLICATION_JSON
                                )
                                .content(
                                        profileBody(
                                                "Unauthorized User",
                                                "FAKE-ID",
                                                "fake@school.edu.ph"
                                        )
                                )
                )
                .andExpect(status().isUnauthorized());
    }

    // ==========================================
    // TEST 13
    // FORGED USER HEADER
    // ==========================================

    @Test
    void forgedUserHeaderCannotAuthenticateOrImpersonate()
            throws Exception {

        Account first = registerAccount();
        Account second = registerAccount();

        mvc.perform(
                        get("/api/auth/me")
                                .header(
                                        "X-User-Id",
                                        first.id()
                                )
                )
                .andExpect(status().isUnauthorized());

        MockHttpSession session = login(first);

        mvc.perform(
                        get("/api/auth/me")
                                .session(session)
                                .header(
                                        "X-User-Id",
                                        second.id()
                                )
                )
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.id")
                                .value(first.id())
                );
    }

    // ==========================================
    // TEST 14
    // CSRF ENFORCEMENT
    // ==========================================

    @Test
    void unsafeRequestsRequireValidCsrfToken()
            throws Exception {

        Account account = registerAccount();

        MockHttpSession session = login(account);

        String body = profileBody(
                "Unauthorized Change",
                account.studentId(),
                account.email()
        );

        mvc.perform(
                        put("/api/auth/profile")
                                .session(session)
                                .contentType(
                                        MediaType.APPLICATION_JSON
                                )
                                .content(body)
                )
                .andExpect(status().isForbidden());

        CsrfSession csrf = csrfSession(session);

        mvc.perform(
                        put("/api/auth/profile")
                                .session(session)
                                .header(
                                        csrf.headerName(),
                                        "invalid-token"
                                )
                                .contentType(
                                        MediaType.APPLICATION_JSON
                                )
                                .content(body)
                )
                .andExpect(status().isForbidden());

        User unchanged = users.findById(account.id())
                .orElseThrow();

        assertEquals(
                account.fullName(),
                unchanged.getFullName()
        );

        mvc.perform(
                        secured(
                                put("/api/auth/profile"),
                                csrf
                        )
                                .contentType(
                                        MediaType.APPLICATION_JSON
                                )
                                .content(body)
                )
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.fullName")
                                .value("Unauthorized Change")
                );
    }

    // ==========================================
    // TEST 15
    // CSRF TOKEN FROM ANOTHER SESSION
    // ==========================================

    @Test
    void csrfTokenCannotBeReusedAcrossSessions()
            throws Exception {

        Account account = registerAccount();

        MockHttpSession session = login(account);

        CsrfSession foreignCsrf = csrfSession(null);

        csrfSession(session);

        mvc.perform(
                        put("/api/auth/profile")
                                .session(session)
                                .header(
                                        foreignCsrf.headerName(),
                                        foreignCsrf.token()
                                )
                                .contentType(
                                        MediaType.APPLICATION_JSON
                                )
                                .content(
                                        profileBody(
                                                "Invalid Change",
                                                account.studentId(),
                                                account.email()
                                        )
                                )
                )
                .andExpect(status().isForbidden());

        User unchanged = users.findById(account.id())
                .orElseThrow();

        assertEquals(
                account.fullName(),
                unchanged.getFullName()
        );
    }

    // ==========================================
    // TEST 16
    // CROSS-ACCOUNT PROFILE ACCESS
    // ==========================================

    @Test
    void userCannotReadAnotherUsersProfile()
            throws Exception {

        Account first = registerAccount();
        Account second = registerAccount();

        MockHttpSession session = login(first);

        mvc.perform(
                        get("/api/auth/" + first.id())
                                .session(session)
                )
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.id")
                                .value(first.id())
                )
                .andExpect(
                        jsonPath("$.password")
                                .doesNotExist()
                );

        mvc.perform(
                        get("/api/auth/" + second.id())
                                .session(session)
                )
                .andExpect(status().isForbidden());
    }

    // ==========================================
    // TEST 17
    // PROFILE UPDATE AND DUPLICATE VALIDATION
    // ==========================================

    @Test
    void profileUpdateIsRestrictedToAuthenticatedUser()
            throws Exception {

        Account first = registerAccount();
        Account second = registerAccount();

        MockHttpSession session = login(first);

        CsrfSession csrf = csrfSession(session);

        String newName = "Updated Security Student";

        mvc.perform(
                        secured(
                                put("/api/auth/profile"),
                                csrf
                        )
                                .header(
                                        "X-User-Id",
                                        second.id()
                                )
                                .contentType(
                                        MediaType.APPLICATION_JSON
                                )
                                .content(
                                        profileBody(
                                                newName,
                                                first.studentId(),
                                                first.email()
                                        )
                                )
                )
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.id")
                                .value(first.id())
                )
                .andExpect(
                        jsonPath("$.fullName")
                                .value(newName)
                )
                .andExpect(
                        jsonPath("$.password")
                                .doesNotExist()
                );

        assertEquals(
                newName,
                users.findById(first.id())
                        .orElseThrow()
                        .getFullName()
        );

        assertEquals(
                second.fullName(),
                users.findById(second.id())
                        .orElseThrow()
                        .getFullName()
        );

        mvc.perform(
                        secured(
                                put("/api/auth/profile"),
                                csrf
                        )
                                .contentType(
                                        MediaType.APPLICATION_JSON
                                )
                                .content(
                                        profileBody(
                                                newName,
                                                first.studentId(),
                                                second.email()
                                        )
                                )
                )
                .andExpect(status().isBadRequest());

        mvc.perform(
                        secured(
                                put("/api/auth/profile"),
                                csrf
                        )
                                .contentType(
                                        MediaType.APPLICATION_JSON
                                )
                                .content(
                                        profileBody(
                                                newName,
                                                second.studentId(),
                                                first.email()
                                        )
                                )
                )
                .andExpect(status().isBadRequest());
    }

    // ==========================================
    // TEST 18
    // PASSWORD CHANGE VALIDATION
    // ==========================================

    @Test
    void passwordChangeRequiresCorrectCurrentPassword()
            throws Exception {

        Account account = registerAccount();

        MockHttpSession session = login(account);

        CsrfSession csrf = csrfSession(session);

        String originalHash =
                users.findById(account.id())
                        .orElseThrow()
                        .getPassword();

        String[][] invalidChanges = {

                {
                        "IncorrectPassword!",
                        NEW_PASSWORD
                },

                {
                        PASSWORD,
                        "short"
                },

                {
                        PASSWORD,
                        PASSWORD
                },

                {
                        "",
                        NEW_PASSWORD
                }
        };

        for (String[] change : invalidChanges) {

            mvc.perform(
                            secured(
                                    put("/api/auth/change-password"),
                                    csrf
                            )
                                    .contentType(
                                            MediaType.APPLICATION_JSON
                                    )
                                    .content(
                                            passwordBody(
                                                    change[0],
                                                    change[1]
                                            )
                                    )
                    )
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.error").isString());
        }

        assertEquals(
                originalHash,
                users.findById(account.id())
                        .orElseThrow()
                        .getPassword()
        );

        mvc.perform(
                        secured(
                                put("/api/auth/change-password"),
                                csrf
                        )
                                .contentType(
                                        MediaType.APPLICATION_JSON
                                )
                                .content(
                                        passwordBody(
                                                PASSWORD,
                                                NEW_PASSWORD
                                        )
                                )
                )
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.message")
                                .value(
                                        "Password updated successfully"
                                )
                );

        User updated = users.findById(account.id())
                .orElseThrow();

        assertNotEquals(
                originalHash,
                updated.getPassword()
        );

        assertNotEquals(
                NEW_PASSWORD,
                updated.getPassword()
        );

        assertTrue(
                passwordEncoder.matches(
                        NEW_PASSWORD,
                        updated.getPassword()
                )
        );

        assertFalse(
                passwordEncoder.matches(
                        PASSWORD,
                        updated.getPassword()
                )
        );

        assertNotNull(updated.getPasswordChangedAt());

        expectLoginFailure(
                account.email(),
                PASSWORD
        );

        login(
                account.email(),
                NEW_PASSWORD,
                account.id()
        );
    }

    // ==========================================
    // TEST 19
    // LEGACY PLAINTEXT PASSWORD MIGRATION
    // ==========================================

    @Test
    void legacyPlaintextPasswordIsMigratedAfterLogin()
            throws Exception {

        String suffix = unique();

        User legacy = new User();

        legacy.setFullName("Legacy Test Account");
        legacy.setStudentId("LEGACY-" + suffix);
        legacy.setEmail(
                "legacy-" + suffix + "@school.edu.ph"
        );
        legacy.setCourse("BSIT");
        legacy.setRole("student");
        legacy.setPassword(PASSWORD);

        legacy = users.saveAndFlush(legacy);

        long userId = legacy.getId();

        assertEquals(
                PASSWORD,
                users.findById(userId)
                        .orElseThrow()
                        .getPassword()
        );

        expectLoginFailure(
                legacy.getEmail(),
                "WrongPassword123!"
        );

        assertEquals(
                PASSWORD,
                users.findById(userId)
                        .orElseThrow()
                        .getPassword()
        );

        login(
                legacy.getEmail(),
                PASSWORD,
                userId
        );

        User migrated = users.findById(userId)
                .orElseThrow();

        assertNotEquals(
                PASSWORD,
                migrated.getPassword()
        );

        assertTrue(
                migrated.getPassword()
                        .startsWith("$2")
        );

        assertTrue(
                passwordEncoder.matches(
                        PASSWORD,
                        migrated.getPassword()
                )
        );
    }

    // ==========================================
    // TEST 20
    // LOGOUT AND SESSION INVALIDATION
    // ==========================================

    @Test
    void logoutInvalidatesAuthenticatedSession()
            throws Exception {

        Account account = registerAccount();

        MockHttpSession session = login(account);

        mvc.perform(
                        get("/api/auth/me")
                                .session(session)
                )
                .andExpect(status().isOk());

        // Logout without CSRF must fail.

        mvc.perform(
                        post("/api/auth/logout")
                                .session(session)
                )
                .andExpect(status().isForbidden());

        // The rejected logout must not destroy the session.

        mvc.perform(
                        get("/api/auth/me")
                                .session(session)
                )
                .andExpect(status().isOk());

        CsrfSession csrf = csrfSession(session);

        mvc.perform(
                        secured(
                                post("/api/auth/logout"),
                                csrf
                        )
                )
                .andExpect(status().isNoContent());

        assertTrue(session.isInvalid());

        mvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized());

        mvc.perform(
                        get("/api/auth/me")
                                .header(
                                        "X-User-Id",
                                        account.id()
                                )
                )
                .andExpect(status().isUnauthorized());
    }
}