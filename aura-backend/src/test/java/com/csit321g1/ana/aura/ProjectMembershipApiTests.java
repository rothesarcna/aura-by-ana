
package com.csit321g1.ana.aura;

import com.csit321g1.ana.aura.model.ProjectMember;
import com.csit321g1.ana.aura.repository.ProjectMemberRepository;
import com.csit321g1.ana.aura.repository.ProjectRepository;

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

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
class ProjectMembershipApiTests {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private ProjectRepository projects;

    @Autowired
    private ProjectMemberRepository members;

    private MockMvc mvc;

    private static final String PASSWORD =
            "MembershipTest123!";

    private record Account(
            Long id,
            String name,
            String email,
            MockHttpSession session
    ) {}

    @BeforeEach
    void setUp() {

        mvc = MockMvcBuilders
                .webAppContextSetup(context)
                .apply(springSecurity())
                .build();
    }

    // ==========================================
    // TEST HELPERS
    // ==========================================

    private Account register(String name)
            throws Exception {

        String unique = UUID.randomUUID()
                .toString()
                .replace("-", "");

        String email =
                unique + "@example.com";

        String studentId =
                "MEM-" + unique;

        String registration = """
                {
                    "fullName": "%s",
                    "studentId": "%s",
                    "email": "%s",
                    "course": "BSIT",
                    "password": "%s"
                }
                """.formatted(
                    name,
                    studentId,
                    email,
                    PASSWORD
                );

        MvcResult registered = mvc.perform(
                    post("/api/auth/register")
                        .with(csrf())
                        .contentType(
                            MediaType.APPLICATION_JSON
                        )
                        .content(registration)
                )
                .andExpect(status().isOk())
                .andReturn();

        Long userId = readId(
                registered.getResponse()
                        .getContentAsString()
        );

        String login = """
                {
                    "identifier": "%s",
                    "password": "%s"
                }
                """.formatted(email, PASSWORD);

        MvcResult loggedIn = mvc.perform(
                    post("/api/auth/login")
                        .with(csrf())
                        .contentType(
                            MediaType.APPLICATION_JSON
                        )
                        .content(login)
                )
                .andExpect(status().isOk())
                .andReturn();

        MockHttpSession session =
                (MockHttpSession) loggedIn
                        .getRequest()
                        .getSession(false);

        assertNotNull(session);

        return new Account(
                userId,
                name,
                email,
                session
        );
    }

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

    private Long readId(String json) {

        java.util.regex.Matcher matcher =
                java.util.regex.Pattern
                    .compile(
                        "\"id\"\\s*:\\s*(\\d+)"
                    )
                    .matcher(json);

        assertTrue(
                matcher.find(),
                "Response must contain an ID: " + json
        );

        return Long.valueOf(matcher.group(1));
    }

    private String projectBody(
            String title,
            String memberEmails
    ) {

        return """
                {
                    "title": "%s",
                    "type": "Capstone",
                    "description": "Membership test",
                    "semester": "2026-2027",
                    "subjectSection": "CSIT321-G1",
                    "deadline": "2027-12-31",
                    "members": [%s]
                }
                """.formatted(
                    title,
                    memberEmails
                );
    }

    private Long createProject(Account owner)
            throws Exception {

        MvcResult result = request(
                post("/api/projects"),
                owner,
                projectBody(
                    "Membership Test " + UUID.randomUUID(),
                    ""
                ),
                201
        );

        return readId(
                result.getResponse()
                        .getContentAsString()
        );
    }

    private String memberBody(String email) {

        return """
                {
                    "email": "%s",
                    "role": "Researcher"
                }
                """.formatted(email);
    }

    private String projectPath(Long projectId) {

        return "/api/projects/" + projectId;
    }

    private String membersPath(Long projectId) {

        return projectPath(projectId) + "/members";
    }

    private String memberPath(
            Long projectId,
            Long memberId
    ) {

        return membersPath(projectId)
                + "/" + memberId;
    }

    private Long addMember(
            Account owner,
            Long projectId,
            Account member
    ) throws Exception {

        MvcResult result = request(
                post(membersPath(projectId)),
                owner,
                memberBody(member.email()),
                201
        );

        return readId(
                result.getResponse()
                        .getContentAsString()
        );
    }

    private ProjectMember createLegacyMember(
            Long projectId,
            String name,
            String email
    ) {

        ProjectMember legacy =
                new ProjectMember();

        legacy.setProject(
                projects.findById(projectId)
                        .orElseThrow()
        );

        legacy.setUser(null);
        legacy.setName(name);
        legacy.setEmail(email);
        legacy.setRole("Researcher");
        legacy.setResponsibilities(
                "Literature review"
        );
        legacy.setActive(true);

        return members.saveAndFlush(legacy);
    }

    // ==========================================
    // TEST 01 — OWNER MEMBERSHIP
    // ==========================================

    @Test
    void creatorAutomaticallyBecomesOwner()
            throws Exception {

        Account owner = register("Project Owner");

        Long projectId = createProject(owner);

        mvc.perform(
                    get(projectPath(projectId))
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.ownerId")
                        .value(owner.id().intValue())
                );

        mvc.perform(
                    get(membersPath(projectId))
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(
                    jsonPath("$[0].userId")
                        .value(owner.id().intValue())
                )
                .andExpect(
                    jsonPath("$[0].registered")
                        .value(true)
                )
                .andExpect(
                    jsonPath("$[0].role")
                        .value("Team Leader")
                );
    }

    // ==========================================
    // TEST 02 — REGISTERED MEMBER ADDITION
    // ==========================================

    @Test
    void ownerCanAddRegisteredMember()
            throws Exception {

        Account owner = register("Owner");
        Account member = register("Researcher");

        Long projectId = createProject(owner);

        mvc.perform(
                    post(membersPath(projectId))
                        .session(owner.session())
                        .with(csrf())
                        .contentType(
                            MediaType.APPLICATION_JSON
                        )
                        .content(memberBody(member.email()))
                )
                .andExpect(status().isCreated())
                .andExpect(
                    jsonPath("$.userId")
                        .value(member.id().intValue())
                )
                .andExpect(
                    jsonPath("$.name")
                        .value(member.name())
                )
                .andExpect(
                    jsonPath("$.email")
                        .value(member.email())
                )
                .andExpect(
                    jsonPath("$.registered")
                        .value(true)
                )
                .andExpect(
                    jsonPath("$.active")
                        .value(true)
                );
    }

    // ==========================================
    // TEST 03 — ACCOUNT IDENTITY
    // ==========================================

    @Test
    void registeredIdentityOverridesManualName()
            throws Exception {

        Account owner = register("Owner");
        Account member = register("Actual Name");

        Long projectId = createProject(owner);

        String body = """
                {
                    "name": "Fake Name",
                    "email": "%s",
                    "role": "Programmer"
                }
                """.formatted(member.email());

        mvc.perform(
                    post(membersPath(projectId))
                        .session(owner.session())
                        .with(csrf())
                        .contentType(
                            MediaType.APPLICATION_JSON
                        )
                        .content(body)
                )
                .andExpect(status().isCreated())
                .andExpect(
                    jsonPath("$.name")
                        .value("Actual Name")
                );
    }

    // ==========================================
    // TEST 04 — NAME-ONLY MEMBERSHIP
    // ==========================================

    @Test
    void nameOnlyMemberIsRejected()
            throws Exception {

        Account owner = register("Owner");

        Long projectId = createProject(owner);

        request(
                post(membersPath(projectId)),
                owner,
                """
                {
                    "name": "Unregistered Member"
                }
                """,
                400
        );

        assertEquals(
                1L,
                members.countByProjectIdAndActiveTrue(
                        projectId
                )
        );
    }

    // ==========================================
    // TEST 05 — UNKNOWN EMAIL
    // ==========================================

    @Test
    void unregisteredEmailIsRejected()
            throws Exception {

        Account owner = register("Owner");

        Long projectId = createProject(owner);

        request(
                post(membersPath(projectId)),
                owner,
                memberBody(
                    UUID.randomUUID() + "@example.com"
                ),
                400
        );
    }

    // ==========================================
    // TEST 06 — CASE-INSENSITIVE EMAIL
    // ==========================================

    @Test
    void emailMatchingIsCaseInsensitive()
            throws Exception {

        Account owner = register("Owner");
        Account member = register("Member");

        Long projectId = createProject(owner);

        request(
                post(membersPath(projectId)),
                owner,
                memberBody(
                    member.email().toUpperCase(
                        java.util.Locale.ROOT
                    )
                ),
                201
        );

        assertTrue(
                members
                    .existsByProjectIdAndUserIdAndActiveTrue(
                        projectId,
                        member.id()
                    )
        );
    }

    // ==========================================
    // TEST 07 — DUPLICATE MEMBERSHIP
    // ==========================================

    @Test
    void duplicateActiveMembershipIsRejected()
            throws Exception {

        Account owner = register("Owner");
        Account member = register("Member");

        Long projectId = createProject(owner);

        addMember(owner, projectId, member);

        request(
                post(membersPath(projectId)),
                owner,
                memberBody(member.email()),
                400
        );

        assertEquals(
                1,
                members
                    .findByProjectIdAndUserIdOrderByIdAsc(
                        projectId,
                        member.id()
                    )
                    .size()
        );
    }

    // ==========================================
    // TEST 08 — DUPLICATE OWNER
    // ==========================================

    @Test
    void ownerCannotBeAddedAgain()
            throws Exception {

        Account owner = register("Owner");

        Long projectId = createProject(owner);

        request(
                post(membersPath(projectId)),
                owner,
                memberBody(owner.email()),
                400
        );
    }

    // ==========================================
    // TEST 09 — SHARED PROJECT ACCESS
    // ==========================================

    @Test
    void addedMemberCanAccessProject()
            throws Exception {

        Account owner = register("Owner");
        Account member = register("Member");

        Long projectId = createProject(owner);

        request(
                get(projectPath(projectId)),
                member,
                null,
                404
        );

        addMember(owner, projectId, member);

        request(
                get(projectPath(projectId)),
                member,
                null,
                200
        );

        mvc.perform(
                    get("/api/projects")
                        .session(member.session())
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(
                    jsonPath("$[0].id")
                        .value(projectId.intValue())
                );
    }

    // ==========================================
    // TEST 10 — OUTSIDER ACCESS
    // ==========================================

    @Test
    void outsiderCannotAccessProjectMembers()
            throws Exception {

        Account owner = register("Owner");
        Account outsider = register("Outsider");

        Long projectId = createProject(owner);

        request(
                get(membersPath(projectId)),
                outsider,
                null,
                404
        );
    }

    // ==========================================
    // TEST 11 — UNAUTHENTICATED ACCESS
    // ==========================================

    @Test
    void unauthenticatedUserCannotViewMembers()
            throws Exception {

        Account owner = register("Owner");

        Long projectId = createProject(owner);

        request(
                get(membersPath(projectId)),
                null,
                null,
                401
        );
    }

    // ==========================================
    // TEST 12 — MEMBER CANNOT ADD MEMBERS
    // ==========================================

    @Test
    void ordinaryMemberCannotAddAnotherMember()
            throws Exception {

        Account owner = register("Owner");
        Account member = register("Member");
        Account third = register("Third Member");

        Long projectId = createProject(owner);

        addMember(owner, projectId, member);

        request(
                post(membersPath(projectId)),
                member,
                memberBody(third.email()),
                403
        );
    }

    // ==========================================
    // TEST 13 — MEMBER CANNOT EDIT MEMBERS
    // ==========================================

    @Test
    void ordinaryMemberCannotEditMembership()
            throws Exception {

        Account owner = register("Owner");
        Account member = register("Member");

        Long projectId = createProject(owner);

        Long memberId =
                addMember(owner, projectId, member);

        request(
                put(memberPath(projectId, memberId)),
                member,
                """
                {
                    "role": "Team Leader"
                }
                """,
                403
        );
    }

    // ==========================================
    // TEST 14 — MEMBER CANNOT REMOVE MEMBERS
    // ==========================================

    @Test
    void ordinaryMemberCannotRemoveMembership()
            throws Exception {

        Account owner = register("Owner");
        Account member = register("Member");

        Long projectId = createProject(owner);

        Long memberId =
                addMember(owner, projectId, member);

        request(
                delete(memberPath(projectId, memberId)),
                member,
                null,
                403
        );
    }

    // ==========================================
    // TEST 15 — PROTECT PROJECT OWNER
    // ==========================================

    @Test
    void projectOwnerCannotBeRemoved()
            throws Exception {

        Account owner = register("Owner");
        Account member = register("Member");

        Long projectId = createProject(owner);

        addMember(owner, projectId, member);

        Long ownerMembershipId = members
                .findByProjectIdAndUserIdAndActiveTrue(
                    projectId,
                    owner.id()
                )
                .orElseThrow()
                .getId();

        request(
                delete(
                    memberPath(
                        projectId,
                        ownerMembershipId
                    )
                ),
                owner,
                null,
                403
        );

        assertTrue(
                members.findById(ownerMembershipId)
                        .orElseThrow()
                        .isActive()
        );
    }

    // ==========================================
    // TEST 16 — PROJECT SETTINGS AUTHORIZATION
    // ==========================================

    @Test
    void ordinaryMemberCannotUpdateProject()
            throws Exception {

        Account owner = register("Owner");
        Account member = register("Member");

        Long projectId = createProject(owner);

        addMember(owner, projectId, member);

        String originalTitle =
                projects.findById(projectId)
                        .orElseThrow()
                        .getTitle();

        request(
                put(projectPath(projectId)),
                member,
                projectBody("Unauthorized Title", ""),
                403
        );

        assertEquals(
                originalTitle,
                projects.findById(projectId)
                        .orElseThrow()
                        .getTitle()
        );
    }

    // ==========================================
    // TEST 17 — OWNER CAN UPDATE PROJECT
    // ==========================================

    @Test
    void ownerCanUpdateProject()
            throws Exception {

        Account owner = register("Owner");

        Long projectId = createProject(owner);

        request(
                put(projectPath(projectId)),
                owner,
                projectBody("Updated Project", ""),
                200
        );

        assertEquals(
                "Updated Project",
                projects.findById(projectId)
                        .orElseThrow()
                        .getTitle()
        );
    }

    // ==========================================
    // TEST 18 — ARCHIVE AUTHORIZATION
    // ==========================================

    @Test
    void ordinaryMemberCannotArchiveProject()
            throws Exception {

        Account owner = register("Owner");
        Account member = register("Member");

        Long projectId = createProject(owner);

        addMember(owner, projectId, member);

        request(
                delete(projectPath(projectId)),
                member,
                null,
                403
        );

        request(
                get(projectPath(projectId)),
                owner,
                null,
                200
        );
    }

    // ==========================================
    // TEST 19 — MEMBERSHIP REMOVAL
    // ==========================================

    @Test
    void removingMemberRevokesProjectAccess()
            throws Exception {

        Account owner = register("Owner");
        Account member = register("Member");

        Long projectId = createProject(owner);

        Long memberId =
                addMember(owner, projectId, member);

        request(
                delete(memberPath(projectId, memberId)),
                owner,
                null,
                200
        );

        assertFalse(
                members.findById(memberId)
                        .orElseThrow()
                        .isActive()
        );

        request(
                get(projectPath(projectId)),
                member,
                null,
                404
        );

        mvc.perform(
                    get("/api/projects")
                        .session(member.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.length()").value(0)
                );
    }

    // ==========================================
    // TEST 20 — REACTIVATION
    // ==========================================

    @Test
    void readdingMemberPreservesMembershipId()
            throws Exception {

        Account owner = register("Owner");
        Account member = register("Member");

        Long projectId = createProject(owner);

        Long originalId =
                addMember(owner, projectId, member);

        request(
                delete(
                    memberPath(projectId, originalId)
                ),
                owner,
                null,
                200
        );

        Long restoredId =
                addMember(owner, projectId, member);

        assertEquals(originalId, restoredId);

        assertTrue(
                members.findById(originalId)
                        .orElseThrow()
                        .isActive()
        );

        request(
                get(projectPath(projectId)),
                member,
                null,
                200
        );
    }

    // ==========================================
    // TEST 21 — LEGACY ACCOUNT LINKING
    // ==========================================

    @Test
    void legacyMemberCanBeLinkedToAccount()
            throws Exception {

        Account owner = register("Owner");
        Account member = register("Actual Member");

        Long projectId = createProject(owner);

        ProjectMember legacy = createLegacyMember(
                projectId,
                "Old Placeholder",
                null
        );

        String body = """
                {
                    "email": "%s"
                }
                """.formatted(member.email());

        mvc.perform(
                    put(
                        memberPath(
                            projectId,
                            legacy.getId()
                        )
                    )
                    .session(owner.session())
                    .with(csrf())
                    .contentType(
                        MediaType.APPLICATION_JSON
                    )
                    .content(body)
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.id")
                        .value(legacy.getId().intValue())
                )
                .andExpect(
                    jsonPath("$.userId")
                        .value(member.id().intValue())
                )
                .andExpect(
                    jsonPath("$.registered")
                        .value(true)
                )
                .andExpect(
                    jsonPath("$.name")
                        .value(member.name())
                )
                .andExpect(
                    jsonPath("$.responsibilities")
                        .value("Literature review")
                );

        request(
                get(projectPath(projectId)),
                member,
                null,
                200
        );
    }

    // ==========================================
    // TEST 22 — LEGACY DUPLICATE LINK
    // ==========================================

    @Test
    void legacyMemberCannotLinkExistingAccountMembership()
            throws Exception {

        Account owner = register("Owner");
        Account member = register("Member");

        Long projectId = createProject(owner);

        addMember(owner, projectId, member);

        ProjectMember legacy = createLegacyMember(
                projectId,
                "Legacy Member",
                null
        );

        request(
                put(
                    memberPath(
                        projectId,
                        legacy.getId()
                    )
                ),
                owner,
                memberBody(member.email()),
                400
        );

        assertNull(
                members.findById(legacy.getId())
                        .orElseThrow()
                        .getUser()
        );
    }

    // ==========================================
    // TEST 23 — LEGACY UNKNOWN ACCOUNT
    // ==========================================

    @Test
    void legacyMemberCannotLinkUnknownEmail()
            throws Exception {

        Account owner = register("Owner");

        Long projectId = createProject(owner);

        ProjectMember legacy = createLegacyMember(
                projectId,
                "Legacy Member",
                null
        );

        request(
                put(
                    memberPath(
                        projectId,
                        legacy.getId()
                    )
                ),
                owner,
                memberBody(
                    UUID.randomUUID() + "@example.com"
                ),
                400
        );
    }

    // ==========================================
    // TEST 24 — MEMBERSHIP TRANSFER
    // ==========================================

    @Test
    void registeredMembershipCannotBeTransferred()
            throws Exception {

        Account owner = register("Owner");
        Account member = register("Member");
        Account other = register("Other Account");

        Long projectId = createProject(owner);

        Long memberId =
                addMember(owner, projectId, member);

        request(
                put(memberPath(projectId, memberId)),
                owner,
                memberBody(other.email()),
                400
        );

        assertTrue(
                members
                    .existsByProjectIdAndUserIdAndActiveTrue(
                        projectId,
                        member.id()
                    )
        );

        assertFalse(
                members
                    .existsByProjectIdAndUserIdAndActiveTrue(
                        projectId,
                        other.id()
                    )
        );
    }

    // ==========================================
    // TEST 25 — INITIAL REGISTERED MEMBERS
    // ==========================================

    @Test
    void projectCreationAcceptsRegisteredEmails()
            throws Exception {

        Account owner = register("Owner");
        Account first = register("First Member");
        Account second = register("Second Member");

        String emails =
                "\"" + first.email() + "\","
                + "\"" + second.email() + "\"";

        MvcResult result = request(
                post("/api/projects"),
                owner,
                projectBody(
                    "Project With Members",
                    emails
                ),
                201
        );

        Long projectId = readId(
                result.getResponse()
                        .getContentAsString()
        );

        assertEquals(
                3L,
                members.countByProjectIdAndActiveTrue(
                        projectId
                )
        );

        request(
                get(projectPath(projectId)),
                first,
                null,
                200
        );

        request(
                get(projectPath(projectId)),
                second,
                null,
                200
        );
    }

    // ==========================================
    // TEST 26 — INITIAL DUPLICATE EMAILS
    // ==========================================

    @Test
    void projectCreationDeduplicatesEmails()
            throws Exception {

        Account owner = register("Owner");
        Account member = register("Member");

        String emails =
                "\"" + owner.email() + "\","
                + "\"" + member.email() + "\","
                + "\"" + member.email() + "\"";

        MvcResult result = request(
                post("/api/projects"),
                owner,
                projectBody(
                    "Deduplicated Project",
                    emails
                ),
                201
        );

        Long projectId = readId(
                result.getResponse()
                        .getContentAsString()
        );

        assertEquals(
                2L,
                members.countByProjectIdAndActiveTrue(
                        projectId
                )
        );
    }

    // ==========================================
    // TEST 27 — PROJECT CREATION ROLLBACK
    // ==========================================

    @Test
    void invalidInitialMemberRollsBackProjectCreation()
            throws Exception {

        Account owner = register("Owner");
        Account member = register("Member");

        long projectsBefore = projects.count();
        long membershipsBefore = members.count();

        String emails =
                "\"" + member.email() + "\","
                + "\""
                + UUID.randomUUID()
                + "@example.com\"";

        request(
                post("/api/projects"),
                owner,
                projectBody(
                    "Invalid Initial Membership",
                    emails
                ),
                400
        );

        assertEquals(
                projectsBefore,
                projects.count()
        );

        assertEquals(
                membershipsBefore,
                members.count()
        );
    }

    // ==========================================
    // TEST 28 — CROSS-PROJECT MEMBERSHIP
    // ==========================================

    @Test
    void membershipCannotBeEditedFromAnotherProject()
            throws Exception {

        Account firstOwner = register("First Owner");
        Account secondOwner = register("Second Owner");
        Account member = register("Member");

        Long firstProject =
                createProject(firstOwner);

        Long secondProject =
                createProject(secondOwner);

        Long memberId = addMember(
                firstOwner,
                firstProject,
                member
        );

        request(
                put(
                    memberPath(
                        secondProject,
                        memberId
                    )
                ),
                secondOwner,
                """
                {
                    "role": "Team Leader"
                }
                """,
                404
        );
    }
}
