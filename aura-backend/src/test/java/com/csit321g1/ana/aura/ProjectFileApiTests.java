package com.csit321g1.ana.aura;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
class ProjectFileApiTests {

    @Autowired
    private WebApplicationContext context;

    private MockMvc mvc;

    private Account owner;

    private Long projectId;

    private Long componentId;

    private static final String PASSWORD =
            "FileTest123!";

    private static final String DOCUMENT_URL =
            "https://example.com/research";

    private static final byte[] DOCUMENT_CONTENT =
            "AURA research document"
                    .getBytes(StandardCharsets.UTF_8);

    private record Account(
            Long id,
            String email,
            MockHttpSession session
    ) {}

    // ==========================================
    // TEST SETUP
    // ==========================================

    @BeforeEach
    void setUp() throws Exception {

        mvc = MockMvcBuilders
                .webAppContextSetup(context)
                .apply(springSecurity())
                .build();

        owner = register("Document Owner");

        projectId = createProject(owner);

        componentId = createComponent(
                owner,
                projectId
        );
    }

    // ==========================================
    // AUTHENTICATION HELPERS
    // ==========================================

    private Account register(String name)
            throws Exception {

        String unique = UUID.randomUUID()
                .toString()
                .replace("-", "");

        String email =
                unique + "@example.com";

        MvcResult registered = request(

                post("/api/auth/register"),

                null,

                """
                {
                    "fullName": "%s",
                    "studentId": "FILE-%s",
                    "email": "%s",
                    "course": "BSIT",
                    "password": "%s"
                }
                """.formatted(
                        name,
                        unique,
                        email,
                        PASSWORD
                ),

                200
        );

        Long id = readId(registered);

        MvcResult loggedIn = request(

                post("/api/auth/login"),

                null,

                """
                {
                    "identifier": "%s",
                    "password": "%s"
                }
                """.formatted(
                        email,
                        PASSWORD
                ),

                200
        );

        MockHttpSession session =
                (MockHttpSession) loggedIn
                        .getRequest()
                        .getSession(false);

        assertNotNull(session);

        return new Account(
                id,
                email,
                session
        );
    }

    // ==========================================
    // REQUEST HELPERS
    // ==========================================

    private MvcResult request(
            AbstractMockHttpServletRequestBuilder<?> builder,
            Account account,
            String body,
            int expected
    ) throws Exception {

        if (account != null) {

            builder.session(
                    account.session()
            );
        }

        if (body != null) {

            builder
                    .contentType(
                            MediaType.APPLICATION_JSON
                    )
                    .content(body);
        }

        return mvc.perform(
                    builder.with(csrf())
                )
                .andExpect(
                        status().is(expected)
                )
                .andReturn();
    }

    private Long readId(MvcResult result)
            throws Exception {

        String json =
                result.getResponse()
                        .getContentAsString();

        Matcher matcher = Pattern
                .compile(
                        "\"id\"\\s*:\\s*(\\d+)"
                )
                .matcher(json);

        assertTrue(
                matcher.find(),
                "Expected an ID: " + json
        );

        return Long.valueOf(
                matcher.group(1)
        );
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
                    "description": "File management test",
                    "semester": "2026-2027",
                    "subjectSection": "CSIT321-G1",
                    "deadline": "2027-12-31",
                    "members": []
                }
                """.formatted(
                        "File Test " + UUID.randomUUID()
                ),

                201
        ));
    }

    private Long createComponent(
            Account account,
            Long pid
    ) throws Exception {

        return readId(request(

                post(
                    "/api/projects/"
                    + pid
                    + "/components"
                ),

                account,

                """
                {
                    "name": "Chapter 2",
                    "type": "Chapter",
                    "description": "Research literature",
                    "dueDate": "2027-12-01"
                }
                """,

                201
        ));
    }

    private Account registerMember(String name)
            throws Exception {

        Account member = register(name);

        request(

                post(projectPath() + "/members"),

                owner,

                """
                {
                    "email": "%s",
                    "role": "Member"
                }
                """.formatted(
                        member.email()
                ),

                201
        );

        return member;
    }

    private String projectPath() {

        return "/api/projects/" + projectId;
    }

    private String filesPath() {

        return projectPath() + "/files";
    }

    private String filePath(Long id) {

        return filesPath() + "/" + id;
    }

    private String componentPath() {

        return projectPath()
                + "/components/"
                + componentId;
    }

    // ==========================================
    // DOCUMENT HELPERS
    // ==========================================

    private MvcResult addLink(
            Account account,
            String kind,
            String name,
            String url,
            Long sectionId,
            int expected
    ) throws Exception {

        return request(

                post(filesPath()),

                account,

                """
                {
                    "kind": "%s",
                    "name": "%s",
                    "url": "%s",
                    "componentId": %s
                }
                """.formatted(
                        kind,
                        name,
                        url,
                        sectionId
                ),

                expected
        );
    }

    private Long createLink(Account account)
            throws Exception {

        return readId(addLink(
                account,
                "LINK",
                "Research Document",
                DOCUMENT_URL,
                componentId,
                201
        ));
    }

    private MvcResult updateFile(
            Account account,
            Long id,
            String name,
            String url,
            Long sectionId,
            int expected
    ) throws Exception {

        String urlJson =
                url == null
                        ? "null"
                        : "\"" + url + "\"";

        return request(

                put(filePath(id)),

                account,

                """
                {
                    "name": "%s",
                    "url": %s,
                    "componentId": %s
                }
                """.formatted(
                        name,
                        urlJson,
                        sectionId
                ),

                expected
        );
    }

    private MvcResult upload(
            Account account,
            String filename,
            byte[] bytes,
            Long sectionId,
            int expected
    ) throws Exception {

        MockMultipartFile file =
                new MockMultipartFile(
                        "file",
                        filename,
                        "application/octet-stream",
                        bytes
                );

        var builder = multipart(
                filesPath() + "/upload"
        )
        .file(file)
        .param("name", "Research Attachment");

        if (sectionId != null) {

            builder.param(
                    "componentId",
                    sectionId.toString()
            );
        }

        return request(
                builder,
                account,
                null,
                expected
        );
    }

    private Long createUpload(Account account)
            throws Exception {

        return readId(upload(
                account,
                "research.txt",
                DOCUMENT_CONTENT,
                componentId,
                201
        ));
    }

    private void assertFileCount(int expected)
            throws Exception {

        mvc.perform(
                    get(filesPath())
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.length()")
                        .value(expected)
                );
    }

    private void assertSectionStatus(
            String expected
    ) throws Exception {

        mvc.perform(
                    get(componentPath())
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.status")
                        .value(expected)
                );
    }

    // ==========================================
    // TEST 01 — EMPTY DOCUMENT COLLECTION
    // ==========================================

    @Test
    void newProjectHasNoDocuments()
            throws Exception {

        assertFileCount(0);
    }

    // ==========================================
    // TEST 02 — CREATE AND PERSIST LINK
    // ==========================================

    @Test
    void createsPersistentProjectLink()
            throws Exception {

        Long id = createLink(owner);

        mvc.perform(
                    get(filePath(id))
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.id")
                        .value(id.intValue())
                )
                .andExpect(
                    jsonPath("$.kind").value("LINK")
                )
                .andExpect(
                    jsonPath("$.url")
                        .value(DOCUMENT_URL)
                )
                .andExpect(
                    jsonPath("$.projectId")
                        .value(projectId.intValue())
                )
                .andExpect(
                    jsonPath("$.componentId")
                        .value(componentId.intValue())
                );

        assertFileCount(1);
    }

    // ==========================================
    // TEST 03 — ACTUAL UPLOADER IDENTITY
    // ==========================================

    @Test
    void recordsAuthenticatedUploader()
            throws Exception {

        Long id = createLink(owner);

        mvc.perform(
                    get(filePath(id))
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.addedById")
                        .value(owner.id().intValue())
                )
                .andExpect(
                    jsonPath("$.addedBy")
                        .value("Document Owner")
                )
                .andExpect(
                    jsonPath("$.createdAt").isNotEmpty()
                )
                .andExpect(
                    jsonPath("$.canEdit").value(true)
                )
                .andExpect(
                    jsonPath("$.canDelete").value(true)
                );
    }

    // ==========================================
    // TEST 04 — ACADEMIC REFERENCE
    // ==========================================

    @Test
    void createsAcademicReference()
            throws Exception {

        Long id = readId(addLink(
                owner,
                "REFERENCE",
                "Research Paper",
                "https://example.com/paper",
                componentId,
                201
        ));

        mvc.perform(
                    get(filePath(id))
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.kind")
                        .value("REFERENCE")
                );

        assertFileCount(1);
    }

    // ==========================================
    // TEST 05 — PROJECT-LEVEL DOCUMENT
    // ==========================================

    @Test
    void allowsDocumentWithoutSection()
            throws Exception {

        Long id = readId(addLink(
                owner,
                "LINK",
                "General Project Resources",
                DOCUMENT_URL,
                null,
                201
        ));

        mvc.perform(
                    get(filePath(id))
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.componentId").isEmpty()
                );
    }

    // ==========================================
    // TEST 06 — DUPLICATE URL
    // ==========================================

    @Test
    void rejectsDuplicateLink()
            throws Exception {

        createLink(owner);

        addLink(
                owner,
                "LINK",
                "Duplicate",
                DOCUMENT_URL,
                componentId,
                400
        );

        assertFileCount(1);
    }

    // ==========================================
    // TEST 07 — BLANK NAME
    // ==========================================

    @Test
    void rejectsBlankDocumentName()
            throws Exception {

        addLink(
                owner,
                "LINK",
                "   ",
                DOCUMENT_URL,
                componentId,
                400
        );

        assertFileCount(0);
    }

    // ==========================================
    // TEST 08 — BLANK URL
    // ==========================================

    @Test
    void rejectsBlankUrl()
            throws Exception {

        addLink(
                owner,
                "LINK",
                "Invalid Link",
                "",
                componentId,
                400
        );

        assertFileCount(0);
    }

    // ==========================================
    // TEST 09 — UNSAFE URL PROTOCOL
    // ==========================================

    @Test
    void rejectsUnsafeUrlProtocols()
            throws Exception {

        for (String url : new String[] {
                "javascript:alert(1)",
                "data:text/html,test",
                "file:///etc/passwd",
                "ftp://example.com/file"
        }) {

            addLink(
                    owner,
                    "LINK",
                    "Unsafe Link",
                    url,
                    componentId,
                    400
            );
        }

        assertFileCount(0);
    }

    // ==========================================
    // TEST 10 — INVALID URL
    // ==========================================

    @Test
    void rejectsMalformedUrl()
            throws Exception {

        addLink(
                owner,
                "LINK",
                "Invalid Link",
                "not-a-valid-url",
                componentId,
                400
        );
    }

    // ==========================================
    // TEST 11 — URL CREDENTIALS
    // ==========================================

    @Test
    void rejectsUrlWithEmbeddedCredentials()
            throws Exception {

        addLink(
                owner,
                "LINK",
                "Invalid Link",
                "https://user:pass@example.com",
                componentId,
                400
        );
    }

    // ==========================================
    // TEST 12 — FAKE FILE RECORD
    // ==========================================

    @Test
    void rejectsFileKindThroughLinkEndpoint()
            throws Exception {

        addLink(
                owner,
                "FILE",
                "Fake Upload",
                DOCUMENT_URL,
                componentId,
                400
        );

        assertFileCount(0);
    }

    // ==========================================
    // TEST 13 — FOREIGN SECTION
    // ==========================================

    @Test
    void rejectsSectionFromAnotherProject()
            throws Exception {

        Long anotherProject =
                createProject(owner);

        Long foreignSection =
                createComponent(
                        owner,
                        anotherProject
                );

        addLink(
                owner,
                "LINK",
                "Foreign Section",
                DOCUMENT_URL,
                foreignSection,
                404
        );

        assertFileCount(0);
    }

    // ==========================================
    // TEST 14 — BINARY UPLOAD
    // ==========================================

    @Test
    void uploadsActualFileContent()
            throws Exception {

        Long id = createUpload(owner);

        mvc.perform(
                    get(filePath(id))
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.kind").value("FILE")
                )
                .andExpect(
                    jsonPath("$.originalFilename")
                        .value("research.txt")
                )
                .andExpect(
                    jsonPath("$.sizeBytes")
                        .value(DOCUMENT_CONTENT.length)
                )
                .andExpect(
                    jsonPath("$.contentType")
                        .value("text/plain")
                )
                .andExpect(
                    jsonPath("$.content").doesNotExist()
                );

        assertFileCount(1);
    }

    // ==========================================
    // TEST 15 — DOWNLOAD ORIGINAL BYTES
    // ==========================================

    @Test
    void downloadsOriginalFileBytes()
            throws Exception {

        Long id = createUpload(owner);

        MvcResult result = mvc.perform(

                    get(filePath(id) + "/download")
                        .session(owner.session())

                )
                .andExpect(status().isOk())
                .andExpect(
                    content().contentType(
                        MediaType.APPLICATION_OCTET_STREAM
                    )
                )
                .andExpect(
                    header().string(
                        "X-Content-Type-Options",
                        "nosniff"
                    )
                )
                .andReturn();

        assertArrayEquals(
                DOCUMENT_CONTENT,
                result.getResponse()
                        .getContentAsByteArray()
        );

        String disposition =
                result.getResponse()
                        .getHeader(
                            "Content-Disposition"
                        );

        assertNotNull(disposition);

        assertTrue(
                disposition.startsWith("attachment")
        );

        assertTrue(
                disposition.contains("research.txt")
        );
    }

    // ==========================================
    // TEST 16 — EMPTY UPLOAD
    // ==========================================

    @Test
    void rejectsEmptyUpload()
            throws Exception {

        upload(
                owner,
                "empty.txt",
                new byte[0],
                componentId,
                400
        );

        assertFileCount(0);
    }

    // ==========================================
    // TEST 17 — FILE SIZE LIMIT
    // ==========================================

    @Test
    void rejectsOversizedUpload()
            throws Exception {

        byte[] oversized =
                new byte[
                    (5 * 1024 * 1024) + 1
                ];

        upload(
                owner,
                "large.txt",
                oversized,
                componentId,
                400
        );

        assertFileCount(0);
    }

    // ==========================================
    // TEST 18 — UNSUPPORTED EXTENSION
    // ==========================================

    @Test
    void rejectsUnsupportedFileExtension()
            throws Exception {

        upload(
                owner,
                "program.exe",
                DOCUMENT_CONTENT,
                componentId,
                400
        );

        assertFileCount(0);
    }

    // ==========================================
    // TEST 19 — SAFE FILENAME
    // ==========================================

    @Test
    void stripsDirectoryFromFilename()
            throws Exception {

        Long id = readId(upload(
                owner,
                "../../research.txt",
                DOCUMENT_CONTENT,
                componentId,
                201
        ));

        mvc.perform(
                    get(filePath(id))
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.originalFilename")
                        .value("research.txt")
                );
    }

    // ==========================================
    // TEST 20 — OWNER EDIT
    // ==========================================

    @Test
    void ownerCanUpdateLink()
            throws Exception {

        Long id = createLink(owner);

        updateFile(
                owner,
                id,
                "Updated Research",
                "https://example.com/updated",
                componentId,
                200
        );

        mvc.perform(
                    get(filePath(id))
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.name")
                        .value("Updated Research")
                )
                .andExpect(
                    jsonPath("$.url")
                        .value(
                            "https://example.com/updated"
                        )
                );

        assertFileCount(1);
    }

    // ==========================================
    // TEST 21 — SECTION REASSIGNMENT
    // ==========================================

    @Test
    void ownerCanReassignDocument()
            throws Exception {

        Long id = createLink(owner);

        Long newSection =
                createComponent(
                        owner,
                        projectId
                );

        updateFile(
                owner,
                id,
                "Research Document",
                DOCUMENT_URL,
                newSection,
                200
        );

        mvc.perform(
                    get(filePath(id))
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.componentId")
                        .value(newSection.intValue())
                );

        updateFile(
                owner,
                id,
                "General Document",
                DOCUMENT_URL,
                null,
                200
        );

        mvc.perform(
                    get(filePath(id))
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.componentId").isEmpty()
                );
    }

    // ==========================================
    // TEST 22 — DUPLICATE URL DURING EDIT
    // ==========================================

    @Test
    void rejectsDuplicateUrlDuringUpdate()
            throws Exception {

        createLink(owner);

        Long second = readId(addLink(
                owner,
                "LINK",
                "Second Document",
                "https://example.com/second",
                componentId,
                201
        ));

        updateFile(
                owner,
                second,
                "Duplicate Document",
                DOCUMENT_URL,
                componentId,
                400
        );

        assertFileCount(2);
    }

    // ==========================================
    // TEST 23 — UPLOAD CANNOT BECOME LINK
    // ==========================================

    @Test
    void rejectsConvertingUploadIntoLink()
            throws Exception {

        Long id = createUpload(owner);

        updateFile(
                owner,
                id,
                "Invalid Conversion",
                DOCUMENT_URL,
                componentId,
                400
        );

        mvc.perform(
                    get(filePath(id) + "/download")
                        .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    content().bytes(DOCUMENT_CONTENT)
                );
    }

    // ==========================================
    // TEST 24 — ARCHIVE DOCUMENT
    // ==========================================

    @Test
    void ownerCanArchiveDocument()
            throws Exception {

        Long id = createUpload(owner);

        request(
                delete(filePath(id)),
                owner,
                null,
                204
        );

        assertFileCount(0);

        request(
                get(filePath(id)),
                owner,
                null,
                404
        );

        request(
                get(filePath(id) + "/download"),
                owner,
                null,
                404
        );
    }

    // ==========================================
    // TEST 25 — MEMBER COLLABORATION
    // ==========================================

    @Test
    void memberCanViewAndDownloadDocuments()
            throws Exception {

        Account member =
                registerMember("Team Member");

        Long id = createUpload(owner);

        mvc.perform(
                    get(filePath(id))
                        .session(member.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.canEdit").value(false)
                )
                .andExpect(
                    jsonPath("$.canDelete").value(false)
                );

        mvc.perform(
                    get(filePath(id) + "/download")
                        .session(member.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    content().bytes(DOCUMENT_CONTENT)
                );
    }

    // ==========================================
    // TEST 26 — MEMBER OWN DOCUMENT
    // ==========================================

    @Test
    void memberCanManageOwnDocument()
            throws Exception {

        Account member =
                registerMember("Document Contributor");

        Long id = createLink(member);

        updateFile(
                member,
                id,
                "Updated Member Document",
                DOCUMENT_URL,
                componentId,
                200
        );

        request(
                delete(filePath(id)),
                member,
                null,
                204
        );

        assertFileCount(0);
    }

    // ==========================================
    // TEST 27 — MEMBER CANNOT MODIFY OTHERS
    // ==========================================

    @Test
    void memberCannotModifyAnotherUsersDocument()
            throws Exception {

        Account member =
                registerMember("Ordinary Member");

        Long id = createLink(owner);

        updateFile(
                member,
                id,
                "Unauthorized Update",
                DOCUMENT_URL,
                componentId,
                403
        );

        request(
                delete(filePath(id)),
                member,
                null,
                403
        );

        assertFileCount(1);
    }

    // ==========================================
    // TEST 28 — OWNER MANAGES TEAM DOCUMENTS
    // ==========================================

    @Test
    void ownerCanManageMemberDocument()
            throws Exception {

        Account member =
                registerMember("Document Contributor");

        Long id = createLink(member);

        updateFile(
                owner,
                id,
                "Owner Updated Document",
                DOCUMENT_URL,
                componentId,
                200
        );

        request(
                delete(filePath(id)),
                owner,
                null,
                204
        );

        assertFileCount(0);
    }

    // ==========================================
    // TEST 29 — OUTSIDER AND CROSS-PROJECT ACCESS
    // ==========================================

    @Test
    void preventsUnauthorizedDocumentAccess()
            throws Exception {

        Account outsider =
                register("Outsider");

        Long id = createUpload(owner);

        request(
                get(filesPath()),
                outsider,
                null,
                404
        );

        request(
                get(filePath(id)),
                outsider,
                null,
                404
        );

        request(
                get(filePath(id) + "/download"),
                outsider,
                null,
                404
        );

        request(
                delete(filePath(id)),
                outsider,
                null,
                404
        );

        Long anotherProject =
                createProject(owner);

        request(
                get(
                    "/api/projects/"
                    + anotherProject
                    + "/files/"
                    + id
                ),
                owner,
                null,
                404
        );

        request(
                get(filesPath()),
                null,
                null,
                401
        );
    }

    // ==========================================
    // TEST 30 — SUBMISSION INDEPENDENCE
    // ==========================================

    @Test
    void documentsDoNotModifySubmissionLifecycle()
            throws Exception {

        Long linkId = createLink(owner);

        Long uploadId = createUpload(owner);

        assertSectionStatus("Pending");

        mvc.perform(
                    get(
                        projectPath()
                        + "/submissions"
                    )
                    .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.length()").value(0)
                );

        request(

                post(
                    componentPath()
                    + "/submissions"
                ),

                owner,

                """
                {
                    "reference": "https://example.com/research",
                    "notes": "Formal research submission"
                }
                """,

                201
        );

        assertSectionStatus("Submitted");

        request(
                delete(filePath(linkId)),
                owner,
                null,
                204
        );

        request(
                delete(filePath(uploadId)),
                owner,
                null,
                204
        );

        assertFileCount(0);

        assertSectionStatus("Submitted");

        mvc.perform(
                    get(
                        projectPath()
                        + "/submissions"
                    )
                    .session(owner.session())
                )
                .andExpect(status().isOk())
                .andExpect(
                    jsonPath("$.length()").value(1)
                )
                .andExpect(
                    jsonPath("$[0].version").value(1)
                )
                .andExpect(
                    jsonPath("$[0].reference")
                        .value(DOCUMENT_URL)
                );
    }
}