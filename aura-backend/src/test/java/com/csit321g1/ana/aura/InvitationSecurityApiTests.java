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
class InvitationSecurityApiTests {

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


    private MvcResult invite(Account sender, Account recipient, int expected) throws Exception {
        return request(post(projectPath() + "/invitations"), sender,
                """
                {"email":"%s"}
                """.formatted(recipient.email()), expected);
    }

    private MvcResult respond(Long id, String action, Account actor, int expected) throws Exception {
        return request(post("/api/invitations/" + id + "/" + action), actor, null, expected);
    }

    private void assertInvitationStatus(MvcResult result, String expected) throws Exception {
        jsonPath("$.status").value(expected).match(result);
    }

    @Test void leaderCanInviteInstructor() throws Exception {
        Account a = register("Instructor", true);
        MvcResult result = invite(owner, a, 200);
        assertInvitationStatus(result, "PENDING");
        jsonPath("$.recipientId").value(a.id().intValue()).match(result);
        request(get(projectPath()+"/invitations"), owner, null, 200);
        request(get("/api/invitations/incoming"), a, null, 200);
    }

    @Test void memberCannotInvite() throws Exception {
        Account member = register("Member", false);
        addMember(member, "Researcher");
        invite(member, register("Instructor", true), 403);
    }

    @Test void studentCannotReceiveInstructorInvitation() throws Exception {
        invite(owner, register("Student", false), 403);
    }

    @Test void duplicatePendingInvitationRejected() throws Exception {
        Account a = register("Instructor", true);
        invite(owner, a, 200);
        invite(owner, a, 400);
    }

    @Test void pendingInvitationGrantsNoAccess() throws Exception {
        Account a = register("Instructor", true);
        invite(owner, a, 200);
        request(get(projectPath()), a, null, 404);
    }

    @Test void onlyRecipientCanAccept() throws Exception {
        Account a = register("Instructor", true);
        Long id = readId(invite(owner, a, 200));
        respond(id, "accept", register("Other Instructor", true), 404);
        respond(id, "accept", owner, 403);
        assertInvitationStatus(respond(id, "accept", a, 200), "ACCEPTED");
    }

    @Test void acceptanceGrantsProjectAccess() throws Exception {
        Account a = register("Instructor", true);
        inviteAndAcceptInstructor(a);
        request(get(projectPath()), a, null, 200);
        request(get(componentPath()), a, null, 200);
    }

    @Test void instructorCannotAccessUnrelatedProject() throws Exception {
        Account a = register("Instructor", true);
        inviteAndAcceptInstructor(a);
        Long other = createProject(owner);
        request(get("/api/projects/"+other), a, null, 404);
    }

    @Test void recipientCanDecline() throws Exception {
        Account a = register("Instructor", true);
        Long id = readId(invite(owner, a, 200));
        assertInvitationStatus(respond(id, "decline", a, 200), "DECLINED");
        request(get(projectPath()), a, null, 404);
    }

    @Test void onlyLeaderCanCancel() throws Exception {
        Account a = register("Instructor", true);
        Account member = register("Member", false);
        addMember(member, "Researcher");
        Long id = readId(invite(owner, a, 200));
        respond(id, "cancel", member, 403);
        assertInvitationStatus(respond(id, "cancel", owner, 200), "CANCELLED");
    }

    @Test void cancelledInvitationCannotBeAccepted() throws Exception {
        Account a = register("Instructor", true);
        Long id = readId(invite(owner, a, 200));
        respond(id, "cancel", owner, 200);
        respond(id, "accept", a, 400);
        request(get(projectPath()), a, null, 404);
    }

    @Test void declinedInstructorCanBeReinvited() throws Exception {
        Account a = register("Instructor", true);
        Long id = readId(invite(owner, a, 200));
        respond(id, "decline", a, 200);
        MvcResult reopened = invite(owner, a, 200);
        assertEquals(id, readId(reopened));
        assertInvitationStatus(reopened, "PENDING");
        respond(id, "accept", a, 200);
    }

    @Test void activeInstructorCannotBeInvitedAgain() throws Exception {
        Account a = register("Instructor", true);
        Long id = readId(invite(owner, a, 200));
        respond(id, "accept", a, 200);
        respond(id, "accept", a, 400);
        invite(owner, a, 400);
    }

    @Test void directInstructorMembershipRejected() throws Exception {
        Account a = register("Instructor", true);
        request(post(projectPath()+"/members"), owner,
                """
                {"email":"%s","role":"Member"}
                """.formatted(a.email()), 400);
    }

    @Test void instructorCannotCreateProject() throws Exception {
        Account a = register("Instructor", true);
        request(post("/api/projects"), a, """
                {"title":"Unauthorized project","type":"Capstone","description":"Test","semester":"2026-2027","subjectSection":"CSIT321-G1","deadline":"2027-12-31","members":[]}
                """, 403);
    }

    @Test void instructorCannotModifySections() throws Exception {
        Account a = register("Instructor", true);
        inviteAndAcceptInstructor(a);
        String body = """
                {"name":"Unauthorized section","type":"Chapter","description":"Test","dueDate":"2027-12-01"}
                """;
        request(post(projectPath()+"/components"), a, body, 403);
        request(put(componentPath()), a, body, 403);
        request(delete(componentPath()), a, null, 403);
    }

    @Test void instructorCannotModifyTasks() throws Exception {
        Account a = register("Instructor", true);
        inviteAndAcceptInstructor(a);
        String body = """
                {"title":"Revision task","componentId":%d}
                """.formatted(componentId);
        String path = projectPath()+"/tasks";
        Long id = readId(request(post(path), owner, body, 201));
        request(post(path), a, body, 403);
        request(put(path+"/"+id), a, body, 403);
        request(patch(path+"/"+id+"/status"), a, "{\"status\":\"Done\"}", 403);
        request(delete(path+"/"+id), a, null, 403);
    }

    @Test void studentCannotReviseOfficialFeedback() throws Exception {
        Account a = register("Official Instructor", true);
        inviteAndAcceptInstructor(a);
        String path = projectPath()+"/feedback";
        MvcResult created = request(post(path), a, """
                {"componentId":%d,"text":"Improve references","givenBy":"Spoofed name"}
                """.formatted(componentId), 201);
        jsonPath("$.givenBy").value("Official Instructor").match(created);
        request(post(path+"/"+readId(created)+"/revise"), owner,
                "{\"text\":\"Unauthorized revision\"}", 403);
    }

    @Test void instructorCanReviewSubmittedWork() throws Exception {
        Account a = register("Instructor", true);
        inviteAndAcceptInstructor(a);
        submit(owner, 201);
        review(a, "Approved", "Approved by instructor", 200);
        assertSectionStatus("Approved");
    }

    @Test void externalReviewRemainsAvailableWithoutInstructor() throws Exception {
        submit(owner, 201);
        review(owner, "Approved", "External adviser approved", 200);
        assertSectionStatus("Approved");
    }


@Test
void leaderCanAssignTaskToRegisteredStudent()
        throws Exception {

    Account student = register("Student Member", false);

    Long memberId = addMember(student, "Researcher");

    request(
            post(projectPath() + "/tasks"),
            owner,
            """
            {
                "title": "Revise literature review",
                "componentId": %d,
                "assigneeId": %d
            }
            """.formatted(componentId, memberId),
            201
    );
}


@Test
void leaderCannotAssignTaskToInstructor()
        throws Exception {

    Account instructor = register("Instructor", true);

    inviteAndAcceptInstructor(instructor);

    MvcResult result = request(
            get(projectPath() + "/members"),
            owner,
            null,
            200
    );

    java.util.List<Number> memberIds =
            com.jayway.jsonpath.JsonPath.read(
                    result.getResponse().getContentAsString(),
                    "$[?(@.userId == "
                            + instructor.id()
                            + ")].id"
            );

    org.junit.jupiter.api.Assertions.assertEquals(
            1,
            memberIds.size(),
            "Expected exactly one instructor membership."
    );

    Long memberId = memberIds.get(0).longValue();

    request(
            post(projectPath() + "/tasks"),
            owner,
            """
            {
                "title": "Unauthorized instructor task",
                "componentId": %d,
                "assigneeId": %d
            }
            """.formatted(componentId, memberId),
            400
    );
}


@Test
void studentCanAssignTaskToSelf()
        throws Exception {

    Account student = register("Student Member", false);

    Long memberId = addMember(student, "Researcher");

    request(
            post(projectPath() + "/tasks"),
            student,
            """
            {
                "title": "Update research references",
                "componentId": %d,
                "assigneeId": %d
            }
            """.formatted(componentId, memberId),
            201
    );
}

@Test
void instructorCannotRecordManualRevision()
        throws Exception {

    Account instructor = register("Instructor", true);

    inviteAndAcceptInstructor(instructor);

    request(
            post(projectPath() + "/revisions"),
            instructor,
            """
            {
                "componentId": %d,
                "summary": "Unauthorized student revision"
            }
            """.formatted(componentId),
            403
    );
}

@Test
void studentCanRecordManualRevision()
        throws Exception {

    Account student = register("Student Member", false);

    addMember(student, "Researcher");

    request(
            post(projectPath() + "/revisions"),
            student,
            """
            {
                "componentId": %d,
                "summary": "Updated literature review references"
            }
            """.formatted(componentId),
            201
    );
}

@Test
void instructorCanViewRevisionHistory()
        throws Exception {

    Account instructor = register("Instructor", true);

    inviteAndAcceptInstructor(instructor);

    request(
            post(projectPath() + "/revisions"),
            owner,
            """
            {
                "componentId": %d,
                "summary": "Completed academic revisions"
            }
            """.formatted(componentId),
            201
    );

    request(
            get(projectPath() + "/history"),
            instructor,
            null,
            200
    );
}

}
