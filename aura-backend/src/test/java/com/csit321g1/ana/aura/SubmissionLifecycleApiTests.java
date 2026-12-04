package com.csit321g1.ana.aura;

import com.csit321g1.ana.aura.model.User;
import com.csit321g1.ana.aura.repository.UserRepository;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
class SubmissionLifecycleApiTests {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private UserRepository users;

    private MockMvc mvc;

    private Account owner;

    private Long projectId;

    private Long componentId;

    private static final String PASSWORD =
            "SubmissionTest123!";

    private record Account(
            Long id,
            String email,
            MockHttpSession session
    ) {}

    @BeforeEach
    void setUp() throws Exception {

        mvc = MockMvcBuilders
                .webAppContextSetup(context)
                .apply(springSecurity())
                .build();

        owner = register("Project Owner", false);

        projectId = createProject(owner);

        componentId = createComponent(
                owner,
                projectId
        );
    }

    // ==========================================
    // ACCOUNT HELPERS
    // ==========================================

    private Account register(
            String name,
            boolean adviser
    ) throws Exception {

        String unique = UUID.randomUUID()
                .toString()
                .replace("-", "");

        String email = unique + "@example.com";

        String registration = """
                {
                    "fullName": "%s",
                    "studentId": "SUB-%s",
                    "email": "%s",
                    "course": "BSIT",
                    "password": "%s"
                }
                """.formatted(
                    name,
                    unique,
                    email,
                    PASSWORD
                );

        MvcResult registered = request(
                post("/api/auth/register"),
                null,
                registration,
                200
        );

        Long userId = readId(registered);

        // Establish a trusted adviser fixture.
        // Registration security is tested separately.
        if (adviser) {

            User user = users.findById(userId)
                    .orElseThrow();

            user.setRole("adviser");

            users.saveAndFlush(user);
        }

        MvcResult loggedIn = request(
                post("/api/auth/login"),
                null,
                """
                {
                    "identifier": "%s",
                    "password": "%s"
                }
                """.formatted(email, PASSWORD),
                200
        );

        MockHttpSession session =
                (MockHttpSession) loggedIn
                        .getRequest()
                        .getSession(false);

        assertNotNull(session);

        return new Account(
                userId,
                email,
                session
        );
    }

    // ==========================================
    // REQUEST HELPERS
    // ==========================================

    private MvcResult request(
            MockHttpServletRequestBuilder builder,
            Account account,
            String body,
            int expected
    ) throws Exception {

        if (account != null) {
            builder.session(account.session());
        }

        if (body != null) {

            builder.contentType(
                    MediaType.APPLICATION_JSON
            ).content(body);
        }

        return mvc.perform(builder.with(csrf()))
                .andExpect(status().is(expected))
                .andReturn();
    }

    private Long readId(MvcResult result)
            throws Exception {

        String json = result.getResponse()
                .getContentAsString();

        Matcher matcher = Pattern
                .compile("\"id\"\\s*:\\s*(\\d+)")
                .matcher(json);

        assertTrue(
                matcher.find(),
                "Expected an ID in response: " + json
        );

        return Long.valueOf(matcher.group(1));
    }

    // ==========================================
    // PROJECT HELPERS
    // ==========================================

    private Long createProject(Account account)
            throws Exception {

        return readId(request(
                post("/api/projects"),
                account,
                """
                {
                    "title": "%s",
                    "type": "Capstone",
                    "description": "Submission lifecycle test",
                    "semester": "2026-2027",
                    "subjectSection": "CSIT321-G1",
                    "deadline": "2027-12-31",
                    "members": []
                }
                """.formatted(
                    "Submission Test " + UUID.randomUUID()
                ),
                201
        ));
    }

    private Long createComponent(
            Account account,
            Long pid
    ) throws Exception {

        return readId(request(
                post("/api/projects/" + pid + "/components"),
                account,
                """
                {
                    "name": "Chapter 2",
                    "type": "Chapter",
                    "description": "Review of related literature",
                    "dueDate": "2027-12-01"
                }
                """,
                201
        ));
    }

    private Long addMember(
            Account account,
            String role
    ) throws Exception {

        return readId(request(
                post(projectPath() + "/members"),
                owner,
                """
                {
                    "email": "%s",
                    "role": "%s"
                }
                """.formatted(
                    account.email(),
                    role
                ),
                201
        ));
    }

    private void inviteAndAcceptInstructor(Account adviser)
            throws Exception {

        Long invitationId = readId(request(
                post(projectPath() + "/invitations"),
                owner,
                """
                {
                    "email": "%s"
                }
                """.formatted(adviser.email()),
                200
        ));

        request(
                post("/api/invitations/" + invitationId + "/accept"),
                adviser,
                null,
                200
        );
    }

    private String projectPath() {

        return "/api/projects/" + projectId;
    }

    private String componentPath() {

        return projectPath()
                + "/components/"
                + componentId;
    }

    private String submissionsPath() {

        return componentPath()
                + "/submissions";
    }

    // ==========================================
    // SUBMISSION HELPERS
    // ==========================================

    private MvcResult submit(
            Account account,
            int expected
    ) throws Exception {

        return request(
                post(submissionsPath()),
                account,
                """
                {
                    "reference": "https://example.com/chapter-2",
                    "notes": "Updated research document"
                }
                """,
                expected
        );
    }

    private MvcResult review(
            Account account,
            String status,
            String note,
            int expected
    ) throws Exception {

        return request(
                patch(componentPath() + "/status"),
                account,
                """
                {
                    "status": "%s",
                    "note": "%s"
                }
                """.formatted(status, note),
                expected
        );
    }

    private void assertSectionStatus(String expected)
            throws Exception {

        mvc.perform(
                    get(componentPath())
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.status").value(expected)
                );
    }

    private void assertSubmissionCount(int expected)
            throws Exception {

        mvc.perform(
                    get(projectPath() + "/submissions")
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.length()").value(expected)
                );
    }

    // ==========================================
    // TEST 01 — INITIAL STATUS
    // ==========================================

    @Test
    void newSectionStartsPending() throws Exception {

        assertSectionStatus("Pending");

        assertSubmissionCount(0);
    }

    // ==========================================
    // TEST 02 — INVALID INITIAL STATUS
    // ==========================================

    @Test
    void rejectsCreatingApprovedSection()
            throws Exception {

        request(
                post(projectPath() + "/components"),
                owner,
                """
                {
                    "name": "Invalid Section",
                    "type": "Chapter",
                    "dueDate": "2027-12-01",
                    "status": "Approved"
                }
                """,
                400
        );
    }

    // ==========================================
    // TEST 03 — INITIAL SUBMISSION
    // ==========================================

    @Test
    void submissionCreatesVersionOne()
            throws Exception {

        submit(owner, 201);

        assertSectionStatus("Submitted");

        mvc.perform(
                    get(projectPath() + "/submissions")
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].version").value(1))
                .andExpect(
                    jsonPath("$[0].status")
                        .value("Submitted")
                )
                .andExpect(
                    jsonPath("$[0].submittedById")
                        .value(owner.id().intValue())
                )
                .andExpect(
                    jsonPath("$[0].submittedAt").isNotEmpty()
                );
    }

    // ==========================================
    // TEST 04 — DIRECT SUBMISSION BYPASS
    // ==========================================

    @Test
    void rejectsDirectSubmittedStatus()
            throws Exception {

        review(
                owner,
                "Submitted",
                "Attempted bypass",
                400
        );

        assertSectionStatus("Pending");

        assertSubmissionCount(0);
    }

    // ==========================================
    // TEST 05 — APPROVAL WITHOUT SUBMISSION
    // ==========================================

    @Test
    void rejectsApprovalWithoutSubmission()
            throws Exception {

        review(
                owner,
                "Approved",
                "Attempted approval",
                400
        );

        assertSectionStatus("Pending");

        assertSubmissionCount(0);
    }

    // ==========================================
    // TEST 06 — DUPLICATE SUBMISSION
    // ==========================================

    @Test
    void rejectsDuplicateSubmission()
            throws Exception {

        submit(owner, 201);

        submit(owner, 400);

        assertSubmissionCount(1);
    }

    // ==========================================
    // TEST 07 — BLANK REFERENCE
    // ==========================================

    @Test
    void rejectsBlankSubmissionReference()
            throws Exception {

        request(
                post(submissionsPath()),
                owner,
                """
                {
                    "reference": "   ",
                    "notes": "Invalid submission"
                }
                """,
                400
        );

        assertSubmissionCount(0);
    }

    // ==========================================
    // TEST 08 — EXTERNAL REVIEW
    // ==========================================

    @Test
    void ownerCanRecordExternalReview()
            throws Exception {

        submit(owner, 201);

        review(
                owner,
                "Under Review",
                "External adviser started reviewing.",
                200
        );

        assertSectionStatus("Under Review");

        mvc.perform(
                    get(projectPath() + "/submissions")
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$[0].status")
                        .value("Under Review")
                )
                .andExpect(
                    jsonPath("$[0].reviewSource")
                        .value("EXTERNAL_ADVISER")
                )
                .andExpect(
                    jsonPath("$[0].reviewedById")
                        .value(owner.id().intValue())
                )
                .andExpect(
                    jsonPath("$[0].reviewedAt").isNotEmpty()
                );
    }

    // ==========================================
    // TEST 09 — EXTERNAL REVIEW DOCUMENTATION
    // ==========================================

    @Test
    void externalReviewRequiresNotes()
            throws Exception {

        submit(owner, 201);

        review(
                owner,
                "Under Review",
                "",
                400
        );

        assertSectionStatus("Submitted");
    }

    // ==========================================
    // TEST 10 — REVISION INSTRUCTIONS
    // ==========================================

    @Test
    void revisionDecisionRequiresInstructions()
            throws Exception {

        submit(owner, 201);

        review(
                owner,
                "For Revision",
                "",
                400
        );

        assertSectionStatus("Submitted");
    }

    // ==========================================
    // TEST 11 — VERSIONED RESUBMISSION
    // ==========================================

    @Test
    void resubmissionPreservesPreviousVersion()
            throws Exception {

        submit(owner, 201);

        review(
                owner,
                "For Revision",
                "Organize related studies by theme.",
                200
        );

        submit(owner, 201);

        assertSectionStatus("Resubmitted");

        mvc.perform(
                    get(projectPath() + "/submissions")
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].version").value(2))
                .andExpect(
                    jsonPath("$[0].status")
                        .value("Resubmitted")
                )
                .andExpect(jsonPath("$[1].version").value(1))
                .andExpect(
                    jsonPath("$[1].status")
                        .value("For Revision")
                )
                .andExpect(
                    jsonPath("$[1].reviewNotes")
                        .value("Organize related studies by theme.")
                );
    }

    // ==========================================
    // TEST 12 — DIRECT RESUBMISSION BYPASS
    // ==========================================

    @Test
    void rejectsDirectResubmissionStatus()
            throws Exception {

        submit(owner, 201);

        review(
                owner,
                "For Revision",
                "Revise the literature review.",
                200
        );

        review(
                owner,
                "Resubmitted",
                "Attempted bypass",
                400
        );

        assertSectionStatus("For Revision");

        assertSubmissionCount(1);
    }

    // ==========================================
    // TEST 13 — APPROVAL SYNCHRONIZATION
    // ==========================================

    @Test
    void approvalSynchronizesSubmissionAndSection()
            throws Exception {

        submit(owner, 201);

        review(
                owner,
                "Approved",
                "External adviser approved Chapter 2.",
                200
        );

        assertSectionStatus("Approved");

        mvc.perform(
                    get(projectPath() + "/submissions")
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$[0].status")
                        .value("Approved")
                )
                .andExpect(
                    jsonPath("$[0].reviewNotes")
                        .value("External adviser approved Chapter 2.")
                );
    }

    // ==========================================
    // TEST 14 — APPROVED SECTION LOCK
    // ==========================================

    @Test
    void approvedSectionCannotReturnToPending()
            throws Exception {

        submit(owner, 201);

        review(
                owner,
                "Approved",
                "Approved externally.",
                200
        );

        review(
                owner,
                "Pending",
                "Attempted reset",
                400
        );

        assertSectionStatus("Approved");
    }

    // ==========================================
    // TEST 15 — STUDENT MEMBER SUBMISSION
    // ==========================================

    @Test
    void registeredStudentMemberCanSubmit()
            throws Exception {

        Account student = register(
                "Student Member",
                false
        );

        addMember(student, "Researcher");

        submit(student, 201);

        assertSectionStatus("Submitted");
    }

    // ==========================================
    // TEST 16 — STUDENT MEMBER REVIEW
    // ==========================================

    @Test
    void ordinaryMemberCannotApprove()
            throws Exception {

        Account student = register(
                "Student Member",
                false
        );

        addMember(student, "Researcher");

        submit(owner, 201);

        review(
                student,
                "Approved",
                "Unauthorized decision",
                403
        );

        assertSectionStatus("Submitted");
    }

    // ==========================================
    // TEST 17 — REGISTERED ADVISER
    // ==========================================

    @Test
    void registeredAdviserCanApprove()
            throws Exception {

        Account adviser = register(
                "Registered Adviser",
                true
        );

        inviteAndAcceptInstructor(adviser);

        submit(owner, 201);

        review(
                adviser,
                "Approved",
                "Research document approved.",
                200
        );

        assertSectionStatus("Approved");

        mvc.perform(
                    get(projectPath() + "/submissions")
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$[0].reviewSource")
                        .value("REGISTERED_ADVISER")
                )
                .andExpect(
                    jsonPath("$[0].reviewedById")
                        .value(adviser.id().intValue())
                )
                .andExpect(
                    jsonPath("$[0].reviewerName")
                        .value("Registered Adviser")
                );
    }

    // ==========================================
    // TEST 18 — ADVISER CANNOT SUBMIT
    // ==========================================

    @Test
    void adviserCannotSubmitStudentWork()
            throws Exception {

        Account adviser = register(
                "Registered Adviser",
                true
        );

        inviteAndAcceptInstructor(adviser);

        submit(adviser, 403);

        assertSectionStatus("Pending");

        assertSubmissionCount(0);
    }

    // ==========================================
    // TEST 19 — OWNER CANNOT BYPASS ADVISER
    // ==========================================

    @Test
    void ownerCannotApproveWhenAdviserParticipates()
            throws Exception {

        Account adviser = register(
                "Registered Adviser",
                true
        );

        inviteAndAcceptInstructor(adviser);

        submit(owner, 201);

        review(
                owner,
                "Approved",
                "Attempted adviser bypass",
                403
        );

        assertSectionStatus("Submitted");
    }

    // ==========================================
    // TEST 20 — PROJECT ISOLATION
    // ==========================================

    @Test
    void outsiderCannotAccessSubmissions()
            throws Exception {

        Account outsider = register(
                "External Student",
                false
        );

        submit(owner, 201);

        request(
                get(projectPath() + "/submissions"),
                outsider,
                null,
                404
        );
    }
}