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

    private Long currentSubmissionId;

    private void completeLatestSubmissionRevision() throws Exception {
        assertNotNull(currentSubmissionId);
        MvcResult feedback = request(get(projectPath() + "/feedback"), owner, null, 200);
        java.util.List<Number> ids = com.jayway.jsonpath.JsonPath.read(
                feedback.getResponse().getContentAsString(),
                "$[?(@.sourceSubmissionId == " + currentSubmissionId + ")].id");
        assertEquals(1, ids.size(), "Expected feedback for the latest submission");
        Long taskId = readId(request(
                post(projectPath() + "/feedback/" + ids.get(0).longValue() + "/tasks"),
                owner,
                """
                {"title":"Address latest submission feedback","description":"Complete required revisions","status":"To Do","priority":"Medium"}
                """, 201));
        request(patch(projectPath() + "/tasks/" + taskId + "/status"), owner,
                """
                {"status":"Done"}
                """, 200);
    }

    private MvcResult submit(
            Account account,
            int expected
    ) throws Exception {

        MvcResult result = request(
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

        if (expected == 201) {
            currentSubmissionId = readId(result);
        }

        return result;
    }

    private MvcResult review(
            Account account,
            String status,
            String note,
            int expected
    ) throws Exception {

        Long submissionId = currentSubmissionId == null
                ? 1L
                : currentSubmissionId;

        return request(
                patch(componentPath() + "/status"),
                account,
                """
                {
                    "status": "%s",
                    "note": "%s",
                    "expectedSubmissionId": %d,
                    "reviewerName": "External Academic Adviser"
                }
                """.formatted(status, note, submissionId),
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

        completeLatestSubmissionRevision();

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


    // ==========================================
    // SUBMISSION-TO-FEEDBACK INTEGRATION
    // ==========================================

    private void assertReviewFeedbackCount(int expected)
            throws Exception {

        mvc.perform(
                    get(projectPath() + "/feedback")
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.length()").value(expected)
                );
    }

    @Test
    void sf01InitialSubmissionDoesNotGenerateFeedback()
            throws Exception {

        submit(owner, 201);

        assertSectionStatus("Submitted");

        assertReviewFeedbackCount(0);
    }

    @Test
    void sf02UnderReviewDoesNotGenerateFeedback()
            throws Exception {

        submit(owner, 201);

        review(
                owner,
                "Under Review",
                "Review has started.",
                200
        );

        assertSectionStatus("Under Review");

        assertReviewFeedbackCount(0);
    }

    @Test
    void sf03ExternalReviewCreatesLinkedFeedback()
            throws Exception {

        Long submissionId = readId(
                submit(owner, 201)
        );

        String note =
                "Strengthen the research methodology.";

        review(
                owner,
                "For Revision",
                note,
                200
        );

        assertSectionStatus("For Revision");

        mvc.perform(
                    get(projectPath() + "/feedback")
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(
                    jsonPath("$[0].sourceSubmissionId")
                        .value(submissionId.intValue())
                )
                .andExpect(
                    jsonPath("$[0].sourceSubmissionVersion")
                        .value(1)
                )
                .andExpect(
                    jsonPath("$[0].sourceReviewSource")
                        .value("EXTERNAL_ADVISER")
                )
                .andExpect(
                    jsonPath("$[0].componentId")
                        .value(componentId.intValue())
                )
                .andExpect(
                    jsonPath("$[0].text").value(note)
                )
                .andExpect(
                    jsonPath("$[0].status").value("Open")
                )
                .andExpect(
                    jsonPath("$[0].version").value(1)
                )
                .andExpect(
                    jsonPath("$[0].openTaskCount").value(0)
                );
    }

    @Test
    void sf04RegisteredAdviserCreatesLinkedFeedback()
            throws Exception {

        Account adviser = register(
                "Academic Adviser",
                true
        );

        inviteAndAcceptInstructor(adviser);

        Long submissionId = readId(
                submit(owner, 201)
        );

        review(
                adviser,
                "For Revision",
                "Provide supporting literature.",
                200
        );

        mvc.perform(
                    get(projectPath() + "/feedback")
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(
                    jsonPath("$[0].sourceSubmissionId")
                        .value(submissionId.intValue())
                )
                .andExpect(
                    jsonPath("$[0].sourceReviewSource")
                        .value("REGISTERED_ADVISER")
                )
                .andExpect(
                    jsonPath("$[0].givenBy")
                        .value("Academic Adviser")
                )
                .andExpect(
                    jsonPath("$[0].recordedByUserId")
                        .value(adviser.id().intValue())
                )
                .andExpect(
                    jsonPath("$[0].text")
                        .value("Provide supporting literature.")
                );
    }

    @Test
    void sf05RepeatedReviewDoesNotDuplicateFeedback()
            throws Exception {

        submit(owner, 201);

        review(
                owner,
                "For Revision",
                "Improve the methodology.",
                200
        );

        review(
                owner,
                "For Revision",
                "Improve the methodology.",
                200
        );

        assertReviewFeedbackCount(1);

        assertSubmissionCount(1);

        assertSectionStatus("For Revision");
    }

    @Test
    void sf06ApprovalDoesNotGenerateFeedback()
            throws Exception {

        submit(owner, 201);

        review(
                owner,
                "Approved",
                "Academic requirements satisfied.",
                200
        );

        assertSectionStatus("Approved");

        assertReviewFeedbackCount(0);
    }

    @Test
    void sf07InvalidReviewDoesNotGenerateFeedback()
            throws Exception {

        submit(owner, 201);

        review(
                owner,
                "For Revision",
                "   ",
                400
        );

        assertSectionStatus("Submitted");

        assertReviewFeedbackCount(0);

        assertSubmissionCount(1);
    }

    @Test
    void sf08SeparateSubmissionsHaveSeparateFeedback()
            throws Exception {

        Long firstSubmissionId = readId(
                submit(owner, 201)
        );

        review(
                owner,
                "For Revision",
                "First submission review instructions.",
                200
        );

        assertReviewFeedbackCount(1);

        completeLatestSubmissionRevision();

        Long secondSubmissionId = readId(
                submit(owner, 201)
        );

        assertNotEquals(
                firstSubmissionId,
                secondSubmissionId
        );

        review(
                owner,
                "For Revision",
                "Second submission review instructions.",
                200
        );

        assertSubmissionCount(2);

        assertReviewFeedbackCount(2);

        mvc.perform(
                    get(projectPath() + "/feedback")
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath(
                        "$[?(@.sourceSubmissionId == "
                            + firstSubmissionId
                            + ")].sourceSubmissionVersion"
                    ).value(
                        org.hamcrest.Matchers.contains(1)
                    )
                )
                .andExpect(
                    jsonPath(
                        "$[?(@.sourceSubmissionId == "
                            + secondSubmissionId
                            + ")].sourceSubmissionVersion"
                    ).value(
                        org.hamcrest.Matchers.contains(2)
                    )
                );
    }



    // ==========================================
    // FEEDBACK VERSIONING AND TASK INTEGRATION
    // ==========================================

    private Long getGeneratedFeedbackId()
            throws Exception {

        MvcResult result = request(
                get(projectPath() + "/feedback"),
                owner,
                null,
                200
        );

        Number feedbackId =
                com.jayway.jsonpath.JsonPath.read(
                    result.getResponse().getContentAsString(),
                    "$[0].id"
                );

        return feedbackId.longValue();
    }

    @Test
    void sf09FeedbackRevisionPreservesSubmissionOrigin()
            throws Exception {

        Long submissionId = readId(
                submit(owner, 201)
        );

        review(
                owner,
                "For Revision",
                "Improve the research objectives.",
                200
        );

        Long originalFeedbackId =
                getGeneratedFeedbackId();

        String feedbackPath =
                projectPath()
                + "/feedback/"
                + originalFeedbackId;

        MvcResult revised = request(
                post(feedbackPath + "/revise"),
                owner,
                """
                {
                    "text": "Improve the objectives and define measurable outcomes.",
                    "reason": "Additional adviser instructions"
                }
                """,
                201
        );

        String response =
                revised.getResponse().getContentAsString();

        Number revisedId =
                com.jayway.jsonpath.JsonPath.read(
                    response,
                    "$.feedback.id"
                );

        assertNotEquals(
                originalFeedbackId,
                revisedId.longValue()
        );

        mvc.perform(
                    get(projectPath()
                        + "/feedback/"
                        + revisedId)
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.feedback.version")
                        .value(2)
                )
                .andExpect(
                    jsonPath("$.feedback.previousFeedbackId")
                        .value(originalFeedbackId.intValue())
                )
                .andExpect(
                    jsonPath("$.feedback.sourceSubmissionId")
                        .value(submissionId.intValue())
                )
                .andExpect(
                    jsonPath("$.feedback.sourceSubmissionVersion")
                        .value(1)
                )
                .andExpect(
                    jsonPath("$.feedback.sourceReviewSource")
                        .value("EXTERNAL_ADVISER")
                )
                .andExpect(
                    jsonPath("$.feedback.status")
                        .value("Open")
                );

        mvc.perform(
                    get(feedbackPath)
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.feedback.status")
                        .value("Superseded")
                )
                .andExpect(
                    jsonPath("$.feedback.sourceSubmissionId")
                        .value(submissionId.intValue())
                )
                .andExpect(
                    jsonPath("$.feedback.version")
                        .value(1)
                );

        assertSubmissionCount(1);

        assertReviewFeedbackCount(1);
    }

    @Test
    void sf10ManualFeedbackRemainsIndependent()
            throws Exception {

        Long submissionId = readId(
                submit(owner, 201)
        );

        review(
                owner,
                "For Revision",
                "Improve the methodology.",
                200
        );

        Long generatedId =
                getGeneratedFeedbackId();

        Long manualId = readId(request(
                post(projectPath() + "/feedback"),
                owner,
                """
                {
                    "componentId": %d,
                    "type": "Feedback",
                    "text": "Check document formatting.",
                    "givenBy": "Research Adviser"
                }
                """.formatted(componentId),
                201
        ));

        assertNotEquals(
                generatedId,
                manualId
        );

        mvc.perform(
                    get(projectPath()
                        + "/feedback/"
                        + manualId)
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.feedback.sourceSubmissionId")
                        .value(org.hamcrest.Matchers.nullValue())
                )
                .andExpect(
                    jsonPath("$.feedback.sourceSubmissionVersion")
                        .value(org.hamcrest.Matchers.nullValue())
                )
                .andExpect(
                    jsonPath("$.feedback.sourceReviewSource")
                        .value(org.hamcrest.Matchers.nullValue())
                );

        mvc.perform(
                    get(projectPath()
                        + "/feedback/"
                        + generatedId)
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.feedback.sourceSubmissionId")
                        .value(submissionId.intValue())
                );

        assertReviewFeedbackCount(2);
    }

    @Test
    void sf11GeneratedFeedbackSupportsCompleteRevisionWorkflow()
            throws Exception {

        Long firstSubmissionId = readId(
                submit(owner, 201)
        );

        review(
                owner,
                "For Revision",
                "Strengthen the research methodology.",
                200
        );

        Long feedbackId =
                getGeneratedFeedbackId();

        String feedbackPath =
                projectPath()
                + "/feedback/"
                + feedbackId;

        Long taskId = readId(request(
                post(feedbackPath + "/tasks"),
                owner,
                """
                {
                    "title": "Revise research methodology",
                    "description": "Address the adviser review instructions.",
                    "status": "To Do",
                    "priority": "High"
                }
                """,
                201
        ));

        String taskPath =
                projectPath()
                + "/tasks/"
                + taskId;

        mvc.perform(
                    get(taskPath)
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.feedbackId")
                        .value(feedbackId.intValue())
                )
                .andExpect(
                    jsonPath("$.componentId")
                        .value(componentId.intValue())
                )
                .andExpect(
                    jsonPath("$.status")
                        .value("To Do")
                );

        mvc.perform(
                    get(feedbackPath)
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.feedback.totalTaskCount")
                        .value(1)
                )
                .andExpect(
                    jsonPath("$.feedback.openTaskCount")
                        .value(1)
                );

        mvc.perform(
                    get(componentPath())
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.progress").value(0)
                )
                .andExpect(
                    jsonPath("$.openTaskCount").value(1)
                );

        // Unfinished revision tasks block resolution.

        request(
                patch(feedbackPath + "/status"),
                owner,
                """
                {
                    "status": "Resolved"
                }
                """,
                400
        );

        // Unfinished revision tasks block resubmission.

        submit(owner, 400);

        assertSubmissionCount(1);

        // Complete the linked revision task.

        request(
                patch(taskPath + "/status"),
                owner,
                """
                {
                    "status": "Done"
                }
                """,
                200
        );

        mvc.perform(
                    get(componentPath())
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.progress").value(100)
                )
                .andExpect(
                    jsonPath("$.openTaskCount").value(0)
                )
                .andExpect(
                    jsonPath("$.completedTaskCount").value(1)
                )
                .andExpect(
                    jsonPath("$.status").value("For Revision")
                );

        // Explicitly resolve the feedback.

        request(
                patch(feedbackPath + "/status"),
                owner,
                """
                {
                    "status": "Resolved"
                }
                """,
                200
        );

        mvc.perform(
                    get(feedbackPath)
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.feedback.status")
                        .value("Resolved")
                )
                .andExpect(
                    jsonPath("$.feedback.openTaskCount")
                        .value(0)
                );

        // Submit the revised academic work.

        Long secondSubmissionId = readId(
                submit(owner, 201)
        );

        assertNotEquals(
                firstSubmissionId,
                secondSubmissionId
        );

        assertSectionStatus("Resubmitted");

        assertSubmissionCount(2);

        // Record the final academic approval.

        review(
                owner,
                "Approved",
                "All requested revisions are complete.",
                200
        );

        assertSectionStatus("Approved");

        assertReviewFeedbackCount(1);

        // Approval must not change the original
        // feedback-to-submission relationship.

        mvc.perform(
                    get(feedbackPath)
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.feedback.sourceSubmissionId")
                        .value(firstSubmissionId.intValue())
                )
                .andExpect(
                    jsonPath("$.feedback.sourceSubmissionVersion")
                        .value(1)
                )
                .andExpect(
                    jsonPath("$.feedback.status")
                        .value("Resolved")
                );
    }

    @Test
    void sf12UnauthorizedReviewCannotGenerateFeedback()
            throws Exception {

        Account adviser = register(
                "Registered Academic Adviser",
                true
        );

        inviteAndAcceptInstructor(adviser);

        submit(owner, 201);

        // The project owner cannot impersonate
        // a participating registered adviser.

        review(
                owner,
                "For Revision",
                "Unauthorized revision instructions.",
                403
        );

        assertSectionStatus("Submitted");

        assertReviewFeedbackCount(0);

        assertSubmissionCount(1);

        // The authorized adviser can request revisions.

        review(
                adviser,
                "For Revision",
                "Provide additional supporting evidence.",
                200
        );

        assertSectionStatus("For Revision");

        assertReviewFeedbackCount(1);

        mvc.perform(
                    get(projectPath() + "/feedback")
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$[0].recordedByUserId")
                        .value(adviser.id().intValue())
                )
                .andExpect(
                    jsonPath("$[0].sourceReviewSource")
                        .value("REGISTERED_ADVISER")
                )
                .andExpect(
                    jsonPath("$[0].text")
                        .value("Provide additional supporting evidence.")
                );
    }


    // ==========================================
    // STRICT SUBMISSION REVIEW SECURITY
    // ==========================================

    private MvcResult strictReview(
            Account account,
            String decision,
            Long submissionId,
            String reviewerName,
            int expected
    ) throws Exception {

        String reviewerJson = reviewerName == null
                ? "null"
                : "\"" + reviewerName + "\"";

        return request(
                patch(componentPath() + "/status"),
                account,
                """
                {
                    "status": "%s",
                    "note": "Review security integration test.",
                    "expectedSubmissionId": %s,
                    "reviewerName": %s
                }
                """.formatted(
                    decision,
                    submissionId,
                    reviewerJson
                ),
                expected
        );
    }

    private void assertUnchangedInitialReview()
            throws Exception {

        assertSectionStatus("Submitted");
        assertSubmissionCount(1);
        assertReviewFeedbackCount(0);

        mvc.perform(
                    get(projectPath() + "/submissions")
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$[0].status")
                        .value("Submitted")
                )
                .andExpect(
                    jsonPath("$[0].reviewedAt").isEmpty()
                );
    }

    @Test
    void sr01MissingSubmissionIdIsRejected()
            throws Exception {

        submit(owner, 201);

        request(
                patch(componentPath() + "/status"),
                owner,
                """
                {
                    "status": "For Revision",
                    "note": "Missing submission identity.",
                    "reviewerName": "External Adviser"
                }
                """,
                400
        );

        assertUnchangedInitialReview();
    }

    @Test
    void sr02NullSubmissionIdIsRejected()
            throws Exception {

        submit(owner, 201);

        strictReview(
                owner,
                "For Revision",
                null,
                "External Adviser",
                400
        );

        assertUnchangedInitialReview();
    }

    @Test
    void sr03NonPositiveSubmissionIdsAreRejected()
            throws Exception {

        submit(owner, 201);

        for (long invalidId : new long[]{0L, -1L}) {

            strictReview(
                    owner,
                    "For Revision",
                    invalidId,
                    "External Adviser",
                    400
            );

            assertUnchangedInitialReview();
        }
    }

    @Test
    void sr04NonexistentSubmissionIdIsRejected()
            throws Exception {

        submit(owner, 201);

        strictReview(
                owner,
                "For Revision",
                Long.MAX_VALUE,
                "External Adviser",
                400
        );

        assertUnchangedInitialReview();
    }

    @Test
    void sr05SubmissionFromAnotherSectionIsRejected()
            throws Exception {

        submit(owner, 201);

        Long otherComponentId =
                createComponent(owner, projectId);

        Long otherSubmissionId = readId(request(
                post(projectPath()
                    + "/components/"
                    + otherComponentId
                    + "/submissions"),
                owner,
                """
                {
                    "reference": "https://example.com/other-section",
                    "notes": "Separate section submission."
                }
                """,
                201
        ));

        strictReview(
                owner,
                "For Revision",
                otherSubmissionId,
                "External Adviser",
                400
        );

        assertSectionStatus("Submitted");
        assertSubmissionCount(2);
        assertReviewFeedbackCount(0);
    }

    @Test
    void sr06OutdatedSubmissionIdIsRejected()
            throws Exception {

        Long firstId = readId(submit(owner, 201));

        strictReview(
                owner,
                "For Revision",
                firstId,
                "External Adviser",
                200
        );

        completeLatestSubmissionRevision();

        Long latestId = readId(submit(owner, 201));

        assertNotEquals(firstId, latestId);

        strictReview(
                owner,
                "Approved",
                firstId,
                "External Adviser",
                400
        );

        assertSectionStatus("Resubmitted");
        assertSubmissionCount(2);
        assertReviewFeedbackCount(1);

        strictReview(
                owner,
                "Approved",
                latestId,
                "External Adviser",
                200
        );

        assertSectionStatus("Approved");
    }

    @Test
    void sr07MissingExternalReviewerIsRejected()
            throws Exception {

        Long id = readId(submit(owner, 201));

        request(
                patch(componentPath() + "/status"),
                owner,
                """
                {
                    "status": "For Revision",
                    "note": "Missing reviewer identity.",
                    "expectedSubmissionId": %d
                }
                """.formatted(id),
                400
        );

        assertUnchangedInitialReview();
    }

    @Test
    void sr08NullAndBlankExternalReviewersAreRejected()
            throws Exception {

        Long id = readId(submit(owner, 201));

        for (String name : new String[]{null, "", "   "}) {

            strictReview(
                    owner,
                    "For Revision",
                    id,
                    name,
                    400
            );

            assertUnchangedInitialReview();
        }
    }

    @Test
    void sr09OversizedExternalReviewerIsRejected()
            throws Exception {

        Long id = readId(submit(owner, 201));

        strictReview(
                owner,
                "For Revision",
                id,
                "A".repeat(151),
                400
        );

        assertUnchangedInitialReview();
    }

    @Test
    void sr10MaximumReviewerLengthIsAccepted()
            throws Exception {

        Long id = readId(submit(owner, 201));

        strictReview(
                owner,
                "Approved",
                id,
                "A".repeat(150),
                200
        );

        assertSectionStatus("Approved");
    }

    @Test
    void sr11ExternalReviewerAttributionIsPreserved()
            throws Exception {

        Long id = readId(submit(owner, 201));

        strictReview(
                owner,
                "For Revision",
                id,
                "  Dr. External Reviewer  ",
                200
        );

        mvc.perform(
                    get(projectPath() + "/submissions")
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$[0].reviewerName")
                        .value("Dr. External Reviewer")
                )
                .andExpect(
                    jsonPath("$[0].reviewedById")
                        .value(owner.id().intValue())
                )
                .andExpect(
                    jsonPath("$[0].reviewSource")
                        .value("EXTERNAL_ADVISER")
                );

        mvc.perform(
                    get(projectPath() + "/feedback")
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(
                    jsonPath("$[0].givenBy")
                        .value("Dr. External Reviewer")
                )
                .andExpect(
                    jsonPath("$[0].sourceSubmissionId")
                        .value(id.intValue())
                );
    }

    @Test
    void sr12RegisteredAdviserCannotSpoofIdentity()
            throws Exception {

        Account adviser = register(
                "Actual Academic Adviser",
                true
        );

        inviteAndAcceptInstructor(adviser);

        Long id = readId(submit(owner, 201));

        strictReview(
                adviser,
                "For Revision",
                id,
                "Spoofed Reviewer",
                200
        );

        mvc.perform(
                    get(projectPath() + "/submissions")
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$[0].reviewerName")
                        .value("Actual Academic Adviser")
                )
                .andExpect(
                    jsonPath("$[0].reviewedById")
                        .value(adviser.id().intValue())
                )
                .andExpect(
                    jsonPath("$[0].reviewSource")
                        .value("REGISTERED_ADVISER")
                );

        mvc.perform(
                    get(projectPath() + "/feedback")
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$[0].givenBy")
                        .value("Actual Academic Adviser")
                );
    }

    @Test
    void sr13UnauthorizedRepeatedDecisionIsRejected()
            throws Exception {

        Account adviser = register(
                "Registered Security Adviser",
                true
        );

        inviteAndAcceptInstructor(adviser);

        Long id = readId(submit(owner, 201));

        strictReview(
                adviser,
                "For Revision",
                id,
                null,
                200
        );

        strictReview(
                owner,
                "For Revision",
                id,
                "Unauthorized Reviewer",
                403
        );

        assertSectionStatus("For Revision");
        assertReviewFeedbackCount(1);
    }

    @Test
    void sr14RepeatedDecisionWithOldVersionIsRejected()
            throws Exception {

        Long firstId = readId(submit(owner, 201));

        strictReview(
                owner,
                "For Revision",
                firstId,
                "External Adviser",
                200
        );

        completeLatestSubmissionRevision();

        Long latestId = readId(submit(owner, 201));

        strictReview(
                owner,
                "For Revision",
                latestId,
                "External Adviser",
                200
        );

        strictReview(
                owner,
                "For Revision",
                firstId,
                "External Adviser",
                400
        );

        assertSectionStatus("For Revision");
        assertSubmissionCount(2);
        assertReviewFeedbackCount(2);
    }

    @Test
    void sr15RepeatedValidReviewDoesNotDuplicateFeedback()
            throws Exception {

        Long id = readId(submit(owner, 201));

        strictReview(
                owner,
                "For Revision",
                id,
                "Original Reviewer",
                200
        );

        Long feedbackId = getGeneratedFeedbackId();

        String before = request(
                get(projectPath() + "/submissions"),
                owner,
                null,
                200
        ).getResponse().getContentAsString();

        strictReview(
                owner,
                "For Revision",
                id,
                "Different Reviewer",
                200
        );

        String after = request(
                get(projectPath() + "/submissions"),
                owner,
                null,
                200
        ).getResponse().getContentAsString();

        org.junit.jupiter.api.Assertions.assertEquals(
                before,
                after
        );

        org.junit.jupiter.api.Assertions.assertEquals(
                feedbackId,
                getGeneratedFeedbackId()
        );

        assertReviewFeedbackCount(1);
        assertSubmissionCount(1);
    }

    @Test
    void sr16RepeatedReviewStillRequiresReviewerName()
            throws Exception {

        Long id = readId(submit(owner, 201));

        strictReview(
                owner,
                "For Revision",
                id,
                "External Adviser",
                200
        );

        strictReview(
                owner,
                "For Revision",
                id,
                null,
                400
        );

        assertSectionStatus("For Revision");
        assertSubmissionCount(1);
        assertReviewFeedbackCount(1);
    }

}
