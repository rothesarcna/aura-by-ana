
package com.csit321g1.ana.aura;

import com.jayway.jsonpath.JsonPath;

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

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;

import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class TaskDuplicateApiTests {

    @Autowired
    WebApplicationContext context;

    private MockMvc mvc;
    private MockHttpSession session;

    private long projectId;
    private long componentId;

    private static final String PASSWORD =
            "DuplicateTest123!";

    private static final String DUPLICATE_MESSAGE =
            "already exists in this section";

    // ==========================================
    // TEST SETUP
    // ==========================================

    @BeforeEach
    void setUp() throws Exception {

        mvc = MockMvcBuilders
                .webAppContextSetup(context)
                .apply(springSecurity())
                .build();

        session = null;

        String suffix =
                UUID.randomUUID().toString();

        String email =
                "duplicate-" + suffix + "@example.com";

        request(
                post("/api/auth/register"),
                """
                {
                    "fullName": "Duplicate Test Student",
                    "studentId": "%s",
                    "email": "%s",
                    "course": "BSIT",
                    "password": "%s"
                }
                """.formatted(
                        "DT-" + suffix.substring(0, 12),
                        email,
                        PASSWORD
                ),
                200
        );

        session = login(email);

        assertNotNull(session);

        projectId = createProject(
                "Task Duplicate Test Project"
        );

        componentId = createComponent(
                projectId,
                "Chapter 1"
        );
    }

    // ==========================================
    // AUTHENTICATION HELPER
    // ==========================================

    private MockHttpSession login(
            String email
    ) throws Exception {

        return (MockHttpSession) mvc.perform(
                post("/api/auth/login")
                        .with(csrf())
                        .contentType(
                                MediaType.APPLICATION_JSON
                        )
                        .content(
                                """
                                {
                                    "identifier": "%s",
                                    "password": "%s"
                                }
                                """.formatted(
                                        email,
                                        PASSWORD
                                )
                        )
        )
        .andExpect(status().isOk())
        .andReturn()
        .getRequest()
        .getSession(false);
    }

    // ==========================================
    // HTTP REQUEST HELPERS
    // ==========================================

    private String request(
            MockHttpServletRequestBuilder builder,
            String body,
            int expectedStatus
    ) throws Exception {

        if (session != null) {
            builder.session(session);
        }

        if (body != null) {

            builder.contentType(
                    MediaType.APPLICATION_JSON
            );

            builder.content(body);
        }

        MvcResult result =
                mvc.perform(builder.with(csrf()))
                        .andReturn();

        String response =
                result.getResponse()
                        .getContentAsString();

        assertEquals(
                expectedStatus,
                result.getResponse().getStatus(),
                "Unexpected HTTP response: " + response
        );

        return response;
    }

    private void assertDuplicateRejected(
            String response
    ) {

        assertTrue(
                response.contains(DUPLICATE_MESSAGE),
                "Expected duplicate-title rejection, "
                        + "but received: "
                        + response
        );
    }

    // ==========================================
    // JSON RESPONSE HELPERS
    // ==========================================

    private long id(String response) {

        return number(response, "$.id");
    }

    private long number(
            String response,
            String path
    ) {

        Number value =
                JsonPath.read(response, path);

        return value.longValue();
    }

    private String text(
            String response,
            String path
    ) {

        return JsonPath.read(response, path);
    }

    private int size(
            String response,
            String path
    ) {

        List<?> values =
                JsonPath.read(response, path);

        return values.size();
    }

    // ==========================================
    // API PATH HELPERS
    // ==========================================

    private String projectPath(long pid) {

        return "/api/projects/" + pid;
    }

    private String projectPath() {

        return projectPath(projectId);
    }

    private String taskPath(long taskId) {

        return projectPath()
                + "/tasks/"
                + taskId;
    }

    private String feedbackPath(long feedbackId) {

        return projectPath()
                + "/feedback/"
                + feedbackId;
    }

    // ==========================================
    // PROJECT AND SECTION FIXTURES
    // ==========================================

    private long createProject(
            String title
    ) throws Exception {

        return id(request(
                post("/api/projects"),
                """
                {
                    "title": "%s",
                    "type": "Capstone",
                    "description": "Duplicate prevention integration testing",
                    "subjectSection": "CSIT321-G1",
                    "semester": "2026-2027"
                }
                """.formatted(title),
                201
        ));
    }

    private long createComponent(
            long pid,
            String name
    ) throws Exception {

        return id(request(
                post(projectPath(pid) + "/components"),
                """
                {
                    "name": "%s",
                    "type": "Chapter",
                    "description": "Academic test section",
                    "dueDate": "%s"
                }
                """.formatted(
                        name,
                        LocalDate.now().plusDays(30)
                ),
                201
        ));
    }

    // ==========================================
    // TASK FIXTURES
    // ==========================================

    private String taskBody(
            long cid,
            String title,
            String taskStatus
    ) {

        return """
                {
                    "componentId": %d,
                    "title": "%s",
                    "description": "Complete the academic revision",
                    "status": "%s",
                    "priority": "Medium",
                    "dueDate": "%s"
                }
                """.formatted(
                        cid,
                        title,
                        taskStatus,
                        LocalDate.now().plusDays(7)
                );
    }

    private long createTask(
            long pid,
            long cid,
            String title,
            String taskStatus
    ) throws Exception {

        return id(request(
                post(projectPath(pid) + "/tasks"),
                taskBody(cid, title, taskStatus),
                201
        ));
    }

    private long createTask(
            String title,
            String taskStatus
    ) throws Exception {

        return createTask(
                projectId,
                componentId,
                title,
                taskStatus
        );
    }

    private String rejectDuplicate(
            String title
    ) throws Exception {

        String response = request(
                post(projectPath() + "/tasks"),
                taskBody(
                        componentId,
                        title,
                        "To Do"
                ),
                400
        );

        assertDuplicateRejected(response);

        return response;
    }

    private String getTask(
            long taskId
    ) throws Exception {

        return request(
                get(taskPath(taskId)),
                null,
                200
        );
    }

    private String getTasks() throws Exception {

        return request(
                get(projectPath() + "/tasks"),
                null,
                200
        );
    }

    private void assertTaskCount(
            int expected
    ) throws Exception {

        assertEquals(
                expected,
                size(getTasks(), "$"),
                "Incorrect active task count"
        );
    }

    private void archiveTask(
            long taskId
    ) throws Exception {

        request(
                delete(taskPath(taskId)),
                null,
                200
        );
    }

    // ==========================================
    // TASK UPDATE HELPERS
    // ==========================================

    private String updateTask(
            long taskId,
            String title,
            String description,
            int expectedStatus
    ) throws Exception {

        return request(
                put(taskPath(taskId)),
                """
                {
                    "title": "%s",
                    "description": "%s",
                    "priority": "High",
                    "dueDate": "%s"
                }
                """.formatted(
                        title,
                        description,
                        LocalDate.now().plusDays(14)
                ),
                expectedStatus
        );
    }

    // ==========================================
    // FEEDBACK FIXTURES
    // ==========================================

    private long createFeedback()
            throws Exception {

        return id(request(
                post(projectPath() + "/feedback"),
                """
                {
                    "componentId": %d,
                    "type": "Feedback",
                    "text": "Improve the research objectives.",
                    "givenBy": "Research Adviser"
                }
                """.formatted(componentId),
                201
        ));
    }

    private long reviseFeedback(
            long feedbackId
    ) throws Exception {

        String response = request(
                post(
                        feedbackPath(feedbackId)
                                + "/revise"
                ),
                """
                {
                    "text": "Rewrite the objectives and clarify the research scope.",
                    "reason": "Updated adviser instructions"
                }
                """,
                201
        );

        return number(
                response,
                "$.feedback.id"
        );
    }

    private String linkedTaskBody(
            String title
    ) {

        return """
                {
                    "title": "%s",
                    "description": "Address the adviser feedback",
                    "status": "To Do",
                    "priority": "Medium"
                }
                """.formatted(title);
    }

    private long createLinkedTask(
            long feedbackId,
            String title
    ) throws Exception {

        return id(request(
                post(
                        feedbackPath(feedbackId)
                                + "/tasks"
                ),
                linkedTaskBody(title),
                201
        ));
    }

    private void rejectLinkedDuplicate(
            long feedbackId,
            String title
    ) throws Exception {

        String response = request(
                post(
                        feedbackPath(feedbackId)
                                + "/tasks"
                ),
                linkedTaskBody(title),
                400
        );

        assertDuplicateRejected(response);
    }

    // ==========================================
    // PROGRESS VERIFICATION
    // ==========================================

    private String getComponent()
            throws Exception {

        return request(
                get(
                        projectPath()
                                + "/components/"
                                + componentId
                ),
                null,
                200
        );
    }

    private void assertProgress(
            int progress,
            int total,
            int completed,
            int open
    ) throws Exception {

        String response =
                getComponent();

        assertEquals(
                progress,
                number(response, "$.progress"),
                "Incorrect section progress"
        );

        assertEquals(
                total,
                number(response, "$.totalTaskCount"),
                "Incorrect total task count"
        );

        assertEquals(
                completed,
                number(response, "$.completedTaskCount"),
                "Incorrect completed task count"
        );

        assertEquals(
                open,
                number(response, "$.openTaskCount"),
                "Incorrect open task count"
        );
    }

    // ==========================================
    // DP01 — IDENTICAL TASK TITLE
    // ==========================================

    @Test
    void rejectsIdenticalTaskTitle()
            throws Exception {

        long original = createTask(
                "Update Abstract",
                "To Do"
        );

        rejectDuplicate("Update Abstract");

        assertTaskCount(1);

        assertEquals(
                "Update Abstract",
                text(getTask(original), "$.title")
        );
    }

    // ==========================================
    // DP02 — CASE INSENSITIVE DUPLICATES
    // ==========================================

    @Test
    void rejectsDuplicateWithDifferentCapitalization()
            throws Exception {

        createTask(
                "Update Abstract",
                "To Do"
        );

        rejectDuplicate("UPDATE ABSTRACT");

        assertTaskCount(1);
    }

    // ==========================================
    // DP03 — EXTRA INTERNAL SPACES
    // ==========================================

    @Test
    void rejectsDuplicateWithExtraInternalSpaces()
            throws Exception {

        createTask(
                "Update Abstract",
                "To Do"
        );

        rejectDuplicate("Update     Abstract");

        assertTaskCount(1);
    }

    // ==========================================
    // DP04 — LEADING AND TRAILING SPACES
    // ==========================================

    @Test
    void rejectsDuplicateWithOuterWhitespace()
            throws Exception {

        createTask(
                "Update Abstract",
                "To Do"
        );

        rejectDuplicate("   Update Abstract   ");

        assertTaskCount(1);
    }

    // ==========================================
    // DP05 — DIFFERENT SECTIONS
    // ==========================================

    @Test
    void allowsSameTitleInDifferentSections()
            throws Exception {

        long secondComponent =
                createComponent(
                        projectId,
                        "Chapter 2"
                );

        long first = createTask(
                "Improve academic writing",
                "To Do"
        );

        long second = createTask(
                projectId,
                secondComponent,
                "Improve academic writing",
                "To Do"
        );

        assertNotEquals(first, second);

        assertEquals(
                componentId,
                number(
                        getTask(first),
                        "$.componentId"
                )
        );

        assertEquals(
                secondComponent,
                number(
                        getTask(second),
                        "$.componentId"
                )
        );

        assertTaskCount(2);
    }

    // ==========================================
    // DP06 — DIFFERENT PROJECTS
    // ==========================================

    @Test
    void allowsSameTitleInDifferentProjects()
            throws Exception {

        long anotherProject =
                createProject(
                        "Second Duplicate Test Project"
                );

        long anotherComponent =
                createComponent(
                        anotherProject,
                        "Chapter 1"
                );

        long first = createTask(
                "Update research objectives",
                "To Do"
        );

        long second = createTask(
                anotherProject,
                anotherComponent,
                "Update research objectives",
                "To Do"
        );

        assertNotEquals(first, second);

        assertEquals(
                projectId,
                number(
                        getTask(first),
                        "$.projectId"
                )
        );

        String secondTask = request(
                get(
                        projectPath(anotherProject)
                                + "/tasks/"
                                + second
                ),
                null,
                200
        );

        assertEquals(
                anotherProject,
                number(secondTask, "$.projectId")
        );

        assertTaskCount(1);

        String otherTasks = request(
                get(
                        projectPath(anotherProject)
                                + "/tasks"
                ),
                null,
                200
        );

        assertEquals(
                1,
                size(otherTasks, "$")
        );
    }

    // ==========================================
    // DP07 — ARCHIVED TASK TITLE REUSE
    // ==========================================

    @Test
    void allowsReuseOfArchivedTaskTitle()
            throws Exception {

        long original = createTask(
                "Update Abstract",
                "To Do"
        );

        archiveTask(original);

        assertTaskCount(0);

        long replacement = createTask(
                "Update Abstract",
                "To Do"
        );

        assertNotEquals(
                original,
                replacement
        );

        request(
                get(taskPath(original)),
                null,
                404
        );

        assertEquals(
                "Update Abstract",
                text(
                        getTask(replacement),
                        "$.title"
                )
        );

        assertTaskCount(1);
    }

    // ==========================================
    // DP08 — COMPLETED TASK DUPLICATES
    // ==========================================

    @Test
    void rejectsDuplicateOfCompletedTask()
            throws Exception {

        long original = createTask(
                "Update Abstract",
                "Done"
        );

        rejectDuplicate("Update Abstract");

        assertEquals(
                "Done",
                text(
                        getTask(original),
                        "$.status"
                )
        );

        assertTaskCount(1);

        assertProgress(
                100,
                1,
                1,
                0
        );
    }

    // ==========================================
    // DP09 — UNCHANGED TASK TITLE
    // ==========================================

    @Test
    void allowsMetadataUpdateWithUnchangedTitle()
            throws Exception {

        long taskId = createTask(
                "Update Abstract",
                "Done"
        );

        String before = getTask(taskId);

        Object completedAt =
                JsonPath.read(
                        before,
                        "$.completedAt"
                );

        assertNotNull(completedAt);

        String result = updateTask(
                taskId,
                "Update Abstract",
                "Updated academic revision details",
                200
        );

        assertEquals(
                "Update Abstract",
                text(result, "$.title")
        );

        assertEquals(
                "Updated academic revision details",
                text(result, "$.description")
        );

        assertEquals(
                "High",
                text(result, "$.priority")
        );

        assertEquals(
                "Done",
                text(result, "$.status")
        );

        assertEquals(
                completedAt,
                JsonPath.read(
                        result,
                        "$.completedAt"
                )
        );

        assertTaskCount(1);

        assertProgress(
                100,
                1,
                1,
                0
        );
    }

    // ==========================================
    // DP10 — RENAME TO EXISTING TITLE
    // ==========================================

    @Test
    void rejectsRenamingTaskToExistingTitle()
            throws Exception {

        long first = createTask(
                "Update Abstract",
                "To Do"
        );

        long second = createTask(
                "Improve Methodology",
                "To Do"
        );

        String response = updateTask(
                second,
                "UPDATE    ABSTRACT",
                "Attempted duplicate title",
                400
        );

        assertDuplicateRejected(response);

        assertEquals(
                "Update Abstract",
                text(
                        getTask(first),
                        "$.title"
                )
        );

        assertEquals(
                "Improve Methodology",
                text(
                        getTask(second),
                        "$.title"
                )
        );

        assertEquals(
                "Complete the academic revision",
                text(
                        getTask(second),
                        "$.description"
                )
        );

        assertTaskCount(2);
    }

    // ==========================================
    // DP11 — RENAME TO UNIQUE TITLE
    // ==========================================

    @Test
    void allowsRenamingTaskToUniqueTitle()
            throws Exception {

        createTask(
                "Update Abstract",
                "To Do"
        );

        long second = createTask(
                "Improve Methodology",
                "In Progress"
        );

        String response = updateTask(
                second,
                "Validate Research Instruments",
                "Review survey and interview instruments",
                200
        );

        assertEquals(
                "Validate Research Instruments",
                text(response, "$.title")
        );

        assertEquals(
                "In Progress",
                text(response, "$.status")
        );

        assertEquals(
                "Validate Research Instruments",
                text(
                        getTask(second),
                        "$.title"
                )
        );

        assertTaskCount(2);
    }

    // ==========================================
    // DP12 — GENERAL AND FEEDBACK-LINKED TASKS
    // ==========================================

    @Test
    void rejectsDuplicatesAcrossTaskCreationEndpoints()
            throws Exception {

        long feedbackId = createFeedback();

        long general = createTask(
                "Rewrite research objectives",
                "To Do"
        );

        rejectLinkedDuplicate(
                feedbackId,
                "Rewrite research objectives"
        );

        long linked = createLinkedTask(
                feedbackId,
                "Clarify research scope"
        );

        rejectDuplicate(
                "CLARIFY RESEARCH SCOPE"
        );

        assertEquals(
                componentId,
                number(
                        getTask(general),
                        "$.componentId"
                )
        );

        assertEquals(
                feedbackId,
                number(
                        getTask(linked),
                        "$.feedbackId"
                )
        );

        assertTaskCount(2);
    }

    // ==========================================
    // DP13 — FEEDBACK VERSION DUPLICATES
    // ==========================================

    @Test
    void rejectsDuplicateAcrossFeedbackVersions()
            throws Exception {

        long originalFeedback =
                createFeedback();

        long originalTask =
                createLinkedTask(
                        originalFeedback,
                        "Rewrite research objectives"
                );

        long latestFeedback =
                reviseFeedback(
                        originalFeedback
                );

        assertNotEquals(
                originalFeedback,
                latestFeedback
        );

        rejectLinkedDuplicate(
                latestFeedback,
                "Rewrite research objectives"
        );

        long newTask = createLinkedTask(
                latestFeedback,
                "Clarify research scope"
        );

        assertEquals(
                originalFeedback,
                number(
                        getTask(originalTask),
                        "$.feedbackId"
                )
        );

        assertEquals(
                latestFeedback,
                number(
                        getTask(newTask),
                        "$.feedbackId"
                )
        );

        assertTaskCount(2);

        String latest = request(
                get(feedbackPath(latestFeedback)),
                null,
                200
        );

        assertEquals(
                2,
                number(
                        latest,
                        "$.feedback.totalTaskCount"
                )
        );

        assertEquals(
                2,
                number(
                        latest,
                        "$.feedback.openTaskCount"
                )
        );
    }

    // ==========================================
    // DP14 — PROGRESS INTEGRITY
    // ==========================================

    @Test
    void rejectedDuplicateDoesNotChangeProgress()
            throws Exception {

        createTask(
                "Update Abstract",
                "Done"
        );

        createTask(
                "Improve Methodology",
                "To Do"
        );

        assertProgress(
                50,
                2,
                1,
                1
        );

        String projectBefore = request(
                get(projectPath()),
                null,
                200
        );

        long progressBefore =
                number(
                        projectBefore,
                        "$.progress"
                );

        // Overall project progress measures approved sections, not task completion.
        // The section remains unapproved despite one of its two tasks being done.
        assertEquals(
                0,
                progressBefore
        );

        rejectDuplicate("Update Abstract");

        rejectDuplicate("Improve Methodology");

        assertProgress(
                50,
                2,
                1,
                1
        );

        String projectAfter = request(
                get(projectPath()),
                null,
                200
        );

        assertEquals(
                progressBefore,
                number(
                        projectAfter,
                        "$.progress"
                )
        );

        assertTaskCount(2);
    }

    // ==========================================
    // DP15 — CONCURRENT DUPLICATE CREATION
    // ==========================================

    @Test
    void concurrentDuplicateRequestsCreateOnlyOneTask()
            throws Exception {

        String body = taskBody(
                componentId,
                "Concurrent revision task",
                "To Do"
        );

        ExecutorService executor =
                Executors.newFixedThreadPool(2);

        CountDownLatch ready =
                new CountDownLatch(2);

        CountDownLatch start =
                new CountDownLatch(1);

        // Both requests use the same authenticated
        // student and target the same project section.

        Callable<MvcResult> createRequest = () -> {

            ready.countDown();

            if (!start.await(
                    10,
                    TimeUnit.SECONDS
            )) {

                throw new IllegalStateException(
                        "Concurrent test start timed out."
                );
            }

            return mvc.perform(
                    post(projectPath() + "/tasks")
                            .session(session)
                            .with(csrf())
                            .contentType(
                                    MediaType.APPLICATION_JSON
                            )
                            .content(body)
            )
            .andReturn();
        };

        try {

            Future<MvcResult> first =
                    executor.submit(createRequest);

            Future<MvcResult> second =
                    executor.submit(createRequest);

            assertTrue(
                    ready.await(
                            10,
                            TimeUnit.SECONDS
                    ),
                    "Both requests must be ready."
            );

            // Release both requests together.
            start.countDown();

            MvcResult firstResult =
                    first.get(
                            30,
                            TimeUnit.SECONDS
                    );

            MvcResult secondResult =
                    second.get(
                            30,
                            TimeUnit.SECONDS
                    );

            int firstStatus =
                    firstResult.getResponse()
                            .getStatus();

            int secondStatus =
                    secondResult.getResponse()
                            .getStatus();

            String firstBody =
                    firstResult.getResponse()
                            .getContentAsString();

            String secondBody =
                    secondResult.getResponse()
                            .getContentAsString();

            List<Integer> statuses =
                    List.of(
                            firstStatus,
                            secondStatus
                    );

            long successfulRequests =
                    statuses.stream()
                            .filter(code -> code == 201)
                            .count();

            long rejectedRequests =
                    statuses.stream()
                            .filter(code -> code == 400)
                            .count();

            assertEquals(
                    1,
                    successfulRequests,
                    "Exactly one request must succeed. "
                            + "First response: "
                            + firstStatus
                            + " "
                            + firstBody
                            + "; Second response: "
                            + secondStatus
                            + " "
                            + secondBody
            );

            assertEquals(
                    1,
                    rejectedRequests,
                    "Exactly one request must be rejected."
            );

            String rejectedBody =
                    firstStatus == 400
                            ? firstBody
                            : secondBody;

            assertDuplicateRejected(
                    rejectedBody
            );

            assertTaskCount(1);

            assertProgress(
                    0,
                    1,
                    0,
                    1
            );

            String tasks = getTasks();

            assertEquals(
                    "Concurrent revision task",
                    text(
                            tasks,
                            "$[0].title"
                    )
            );

        } finally {

            start.countDown();

            executor.shutdownNow();

            executor.awaitTermination(
                    10,
                    TimeUnit.SECONDS
            );
        }
    }


    // ==========================================
    // CONCURRENT MUTATION TEST HELPERS
    // ==========================================

    private MvcResult performMutation(
            MockHttpServletRequestBuilder builder,
            String body
    ) throws Exception {

        builder.session(session).with(csrf());

        if (body != null) {
            builder.contentType(
                    MediaType.APPLICATION_JSON
            ).content(body);
        }

        return mvc.perform(builder).andReturn();
    }

    private List<MvcResult> runConcurrentMutations(
            Callable<MvcResult> firstRequest,
            Callable<MvcResult> secondRequest
    ) throws Exception {

        ExecutorService executor =
                Executors.newFixedThreadPool(2);

        CountDownLatch ready =
                new CountDownLatch(2);

        CountDownLatch start =
                new CountDownLatch(1);

        try {
            Future<MvcResult> first =
                    executor.submit(() -> {
                        ready.countDown();

                        if (!start.await(
                                10,
                                TimeUnit.SECONDS
                        )) {
                            throw new IllegalStateException(
                                    "First request timed out."
                            );
                        }

                        return firstRequest.call();
                    });

            Future<MvcResult> second =
                    executor.submit(() -> {
                        ready.countDown();

                        if (!start.await(
                                10,
                                TimeUnit.SECONDS
                        )) {
                            throw new IllegalStateException(
                                    "Second request timed out."
                            );
                        }

                        return secondRequest.call();
                    });

            assertTrue(
                    ready.await(
                            10,
                            TimeUnit.SECONDS
                    ),
                    "Both requests must be ready."
            );

            start.countDown();

            return List.of(
                    first.get(30, TimeUnit.SECONDS),
                    second.get(30, TimeUnit.SECONDS)
            );

        } finally {
            start.countDown();

            executor.shutdownNow();

            executor.awaitTermination(
                    10,
                    TimeUnit.SECONDS
            );
        }
    }

    private String mutationBody(
            String title,
            String description
    ) {
        return """
                {
                    "title": "%s",
                    "description": "%s",
                    "priority": "High"
                }
                """.formatted(
                        title,
                        description
                );
    }

    private int responseStatus(MvcResult result) {
        return result.getResponse().getStatus();
    }

    private String responseBody(
            MvcResult result
    ) throws Exception {

        return result.getResponse()
                .getContentAsString();
    }

    private void assertConcurrentDuplicateResult(
            List<MvcResult> results,
            int successStatus
    ) throws Exception {

        long successes = results.stream()
                .filter(result ->
                        responseStatus(result)
                                == successStatus
                )
                .count();

        long rejected = results.stream()
                .filter(result ->
                        responseStatus(result) == 400
                )
                .count();

        String diagnostic =
                "First response: "
                + responseStatus(results.get(0))
                + " "
                + responseBody(results.get(0))
                + "; Second response: "
                + responseStatus(results.get(1))
                + " "
                + responseBody(results.get(1));

        assertEquals(
                1,
                successes,
                diagnostic
        );

        assertEquals(
                1,
                rejected,
                diagnostic
        );

        for (MvcResult result : results) {
            if (responseStatus(result) == 400) {
                assertDuplicateRejected(
                        responseBody(result)
                );
            }
        }
    }

    // ==========================================
    // DP16 - CONCURRENT TASK RENAMING
    // ==========================================

    @Test
    void concurrentRenamesAllowOnlyOneMatchingTitle()
            throws Exception {

        long first = createTask(
                "Revise Abstract",
                "To Do"
        );

        long second = createTask(
                "Improve Methodology",
                "To Do"
        );

        List<MvcResult> results =
                runConcurrentMutations(
                        () -> performMutation(
                                put(taskPath(first)),
                                mutationBody(
                                        "Update Research",
                                        "First task update"
                                )
                        ),
                        () -> performMutation(
                                put(taskPath(second)),
                                mutationBody(
                                        "Update Research",
                                        "Second task update"
                                )
                        )
                );

        assertConcurrentDuplicateResult(
                results,
                200
        );

        String firstTitle = text(
                getTask(first),
                "$.title"
        );

        String secondTitle = text(
                getTask(second),
                "$.title"
        );

        assertNotEquals(
                firstTitle,
                secondTitle
        );

        if (responseStatus(results.get(0)) == 200) {

            assertEquals(
                    "Update Research",
                    firstTitle
            );

            assertEquals(
                    "Improve Methodology",
                    secondTitle
            );

        } else {

            assertEquals(
                    "Revise Abstract",
                    firstTitle
            );

            assertEquals(
                    "Update Research",
                    secondTitle
            );
        }

        assertTaskCount(2);

        assertProgress(
                0,
                2,
                0,
                2
        );
    }

    // ==========================================
    // DP17 - CONCURRENT CREATION AND RENAMING
    // ==========================================

    @Test
    void concurrentCreationAndRenamePreventDuplicate()
            throws Exception {

        long existing = createTask(
                "Original Task",
                "To Do"
        );

        List<MvcResult> results =
                runConcurrentMutations(
                        () -> performMutation(
                                post(
                                        projectPath()
                                        + "/tasks"
                                ),
                                taskBody(
                                        componentId,
                                        "Update Research",
                                        "To Do"
                                )
                        ),
                        () -> performMutation(
                                put(taskPath(existing)),
                                mutationBody(
                                        "Update Research",
                                        "Rename existing task"
                                )
                        )
                );

        MvcResult creation = results.get(0);
        MvcResult rename = results.get(1);

        int creationStatus =
                responseStatus(creation);

        int renameStatus =
                responseStatus(rename);

        if (creationStatus == 201) {

            assertEquals(
                    400,
                    renameStatus,
                    responseBody(rename)
            );

            assertDuplicateRejected(
                    responseBody(rename)
            );

            assertEquals(
                    "Original Task",
                    text(
                            getTask(existing),
                            "$.title"
                    )
            );

            assertTaskCount(2);

        } else {

            assertEquals(
                    400,
                    creationStatus,
                    responseBody(creation)
            );

            assertEquals(
                    200,
                    renameStatus,
                    responseBody(rename)
            );

            assertDuplicateRejected(
                    responseBody(creation)
            );

            assertEquals(
                    "Update Research",
                    text(
                            getTask(existing),
                            "$.title"
                    )
            );

            assertTaskCount(1);
        }

        List<String> titles =
                JsonPath.read(
                        getTasks(),
                        "$[*].title"
                );

        assertEquals(
                1,
                titles.stream()
                        .filter(
                                "Update Research"::equals
                        )
                        .count()
        );
    }

    // ==========================================
    // DP18 - CONCURRENT METADATA AND STATUS
    // ==========================================

    @Test
    void concurrentMetadataAndStatusChangesArePreserved()
            throws Exception {

        long taskId = createTask(
                "Original Task",
                "To Do"
        );

        List<MvcResult> results =
                runConcurrentMutations(
                        () -> performMutation(
                                put(taskPath(taskId)),
                                mutationBody(
                                        "Updated Task",
                                        "Updated revision instructions"
                                )
                        ),
                        () -> performMutation(
                                patch(
                                        taskPath(taskId)
                                        + "/status"
                                ),
                                """
                                {
                                    "status": "Done"
                                }
                                """
                        )
                );

        for (MvcResult result : results) {

            assertEquals(
                    200,
                    responseStatus(result),
                    responseBody(result)
            );
        }

        String persisted = getTask(taskId);

        assertEquals(
                "Updated Task",
                text(persisted, "$.title")
        );

        assertEquals(
                "Updated revision instructions",
                text(persisted, "$.description")
        );

        assertEquals(
                "High",
                text(persisted, "$.priority")
        );

        assertEquals(
                "Done",
                text(persisted, "$.status")
        );

        assertNotNull(
                JsonPath.read(
                        persisted,
                        "$.completedAt"
                )
        );

        assertTaskCount(1);

        assertProgress(
                100,
                1,
                1,
                0
        );
    }

    // ==========================================
    // DP19 - CONCURRENT ARCHIVING AND EDITING
    // ==========================================

    @Test
    void concurrentArchiveAndEditCannotRestoreTask()
            throws Exception {

        long taskId = createTask(
                "Original Task",
                "To Do"
        );

        List<MvcResult> results =
                runConcurrentMutations(
                        () -> performMutation(
                                delete(taskPath(taskId)),
                                null
                        ),
                        () -> performMutation(
                                put(taskPath(taskId)),
                                mutationBody(
                                        "Updated Task",
                                        "Concurrent metadata update"
                                )
                        )
                );

        MvcResult archive = results.get(0);
        MvcResult edit = results.get(1);

        assertEquals(
                200,
                responseStatus(archive),
                responseBody(archive)
        );

        int editStatus =
                responseStatus(edit);

        assertTrue(
                editStatus == 200
                        || editStatus == 404,
                "Unexpected edit response: "
                        + editStatus
                        + " "
                        + responseBody(edit)
        );

        assertTaskCount(0);

        request(
                get(taskPath(taskId)),
                null,
                404
        );

        assertProgress(
                0,
                0,
                0,
                0
        );

        // The archived task must not prevent
        // another active task using the old title.

        long replacement = createTask(
                "Original Task",
                "To Do"
        );

        assertNotEquals(
                taskId,
                replacement
        );

        assertTaskCount(1);
    }

}
