
package com.csit321g1.ana.aura;

import com.csit321g1.ana.aura.model.ProjectComponent;
import com.csit321g1.ana.aura.model.WorkStatus;
import com.csit321g1.ana.aura.repository.ProjectComponentRepository;
import com.csit321g1.ana.aura.service.ProjectSnapshot;

import com.jayway.jsonpath.JsonPath;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.time.LocalDate;
import java.util.UUID;
import java.util.List;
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
class ProjectProgressApiTests {

    @Autowired
    WebApplicationContext context;

    @Autowired
    ProjectComponentRepository components;

    private MockMvc mvc;
    private MockHttpSession session;
    private long projectId;
    private int taskSequence;

    private final java.util.Map<Long, Long> submissionIds =
            new java.util.concurrent.ConcurrentHashMap<>();

    private static final String PASSWORD =
            "ProgressTest123!";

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
        taskSequence = 0;
        submissionIds.clear();

        String suffix =
                UUID.randomUUID().toString();

        String email =
                "progress-" + suffix + "@example.com";

        request(
                post("/api/auth/register"),
                """
                {
                    "fullName": "Progress Test Student",
                    "studentId": "%s",
                    "email": "%s",
                    "course": "BSIT",
                    "password": "%s"
                }
                """.formatted(
                        "PT-" + suffix.substring(0, 12),
                        email,
                        PASSWORD
                ),
                200
        );

        session = (MockHttpSession) mvc.perform(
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

        assertNotNull(session);

        projectId = createProject();
    }

    // ==========================================
    // REQUEST HELPERS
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

        return mvc.perform(builder.with(csrf()))
                .andExpect(status().is(expectedStatus))
                .andReturn()
                .getResponse()
                .getContentAsString();
    }

    private long readId(String response) {

        Number value =
                JsonPath.read(response, "$.id");

        return value.longValue();
    }

    private int number(
            String response,
            String field
    ) {

        Number value = JsonPath.read(
                response,
                "$." + field
        );

        return value.intValue();
    }

    private String text(
            String response,
            String field
    ) {

        return JsonPath.read(
                response,
                "$." + field
        );
    }

    private boolean flag(
            String response,
            String field
    ) {

        return JsonPath.read(
                response,
                "$." + field
        );
    }

    private String projectPath() {
        return "/api/projects/" + projectId;
    }

    private String componentPath(long componentId) {

        return projectPath()
                + "/components/"
                + componentId;
    }

    private String taskPath(long taskId) {

        return projectPath()
                + "/tasks/"
                + taskId;
    }

    private long createProject() throws Exception {

        return readId(
                request(
                        post("/api/projects"),
                        """
                        {
                            "title": "Automatic Progress Test",
                            "type": "Capstone",
                            "description": "Progress integration test",
                            "subjectSection": "CSIT321-G1",
                            "semester": "2026-2027"
                        }
                        """,
                        201
                )
        );
    }

    private String componentBody(
            String name,
            int legacyProgress
    ) {

        return """
                {
                    "name": "%s",
                    "type": "Chapter",
                    "description": "Test section",
                    "dueDate": "%s",
                    "progress": %d
                }
                """.formatted(
                        name,
                        LocalDate.now().plusDays(30),
                        legacyProgress
                );
    }

    private long createComponent(
            String name
    ) throws Exception {

        return readId(
                request(
                        post(projectPath() + "/components"),
                        componentBody(name, 0),
                        201
                )
        );
    }

    private String getComponent(
            long componentId
    ) throws Exception {

        return request(
                get(componentPath(componentId)),
                null,
                200
        );
    }

    private String getProject() throws Exception {

        return request(
                get(projectPath()),
                null,
                200
        );
    }

    private String taskBody(
            long componentId,
            String taskStatus
    ) {

        return """
                {
                    "componentId": %d,
                    "title": "%s",
                    "description": "Complete the required revision",
                    "status": "%s",
                    "priority": "Medium",
                    "dueDate": "%s"
                }
                """.formatted(
                        componentId,
                        nextTaskTitle(), taskStatus,
                        LocalDate.now().plusDays(7)
                );
    }

    private long createTask(
            long componentId,
            String taskStatus
    ) throws Exception {

        return readId(
                request(
                        post(projectPath() + "/tasks"),
                        taskBody(componentId, taskStatus),
                        201
                )
        );
    }

    private String changeTaskStatus(
            long taskId,
            String taskStatus,
            int expectedStatus
    ) throws Exception {

        return request(
                patch(taskPath(taskId) + "/status"),
                """
                {
                    "status": "%s"
                }
                """.formatted(taskStatus),
                expectedStatus
        );
    }

    private String changeComponentStatus(
            long componentId,
            String componentStatus,
            int expectedStatus
    ) throws Exception {

        return request(
                patch(
                        componentPath(componentId)
                                + "/status"
                ),
                """
                {
                    "status": "%s",
                    "note": "External adviser decision recorded for integration testing.",
                    "expectedSubmissionId": %d,
                    "reviewerName": "External Academic Adviser"
                }
                """.formatted(
                        componentStatus,
                        submissionIds.getOrDefault(componentId, 1L)
                ),
                expectedStatus
        );
    }

    private void archiveTask(
            long taskId,
            int expectedStatus
    ) throws Exception {

        request(
                delete(taskPath(taskId)),
                null,
                expectedStatus
        );
    }

    private void assertProgress(
            long componentId,
            int progress,
            int total,
            int completed,
            int open
    ) throws Exception {

        String response =
                getComponent(componentId);

        assertEquals(
                progress,
                number(response, "progress"),
                "Incorrect section progress"
        );

        assertEquals(
                total,
                number(response, "totalTaskCount"),
                "Incorrect total task count"
        );

        assertEquals(
                completed,
                number(response, "completedTaskCount"),
                "Incorrect completed task count"
        );

        assertEquals(
                open,
                number(response, "openTaskCount"),
                "Incorrect open task count"
        );
    }

    private void assertProjectProgress(
            int expected
    ) throws Exception {

        assertEquals(
                expected,
                number(getProject(), "progress")
        );
    }

    private long createFeedback(
            long componentId
    ) throws Exception {

        return readId(
                request(
                        post(projectPath() + "/feedback"),
                        """
                        {
                            "componentId": %d,
                            "text": "Improve the research objectives."
                        }
                        """.formatted(componentId),
                        201
                )
        );
    }

    private long createFeedbackTask(
            long feedbackId
    ) throws Exception {

        return readId(
                request(
                        post(
                                projectPath()
                                        + "/feedback/"
                                        + feedbackId
                                        + "/tasks"
                        ),
                        """
                        {
                            "title": "Rewrite objectives",
                            "description": "Address adviser feedback",
                            "priority": "Medium"
                        }
                        """,
                        201
                )
        );
    }

    private long createLatestSubmissionRevisionTask(long componentId) throws Exception {
        long submissionId = submissionIds.get(componentId);
        String response = request(get(projectPath() + "/feedback"), null, 200);
        List<Number> ids = JsonPath.read(response,
                "$[?(@.sourceSubmissionId == " + submissionId + ")].id");
        assertEquals(1, ids.size(), "Expected feedback for the latest submission");
        return createFeedbackTask(ids.get(0).longValue());
    }

    private String submit(
            long componentId,
            int expectedStatus
    ) throws Exception {

        String response = request(
                post(
                        componentPath(componentId)
                                + "/submissions"
                ),
                """
                {
                    "reference": "https://example.com/document",
                    "notes": "Academic submission"
                }
                """,
                expectedStatus
        );

        if (expectedStatus == 201) {
            submissionIds.put(
                    componentId,
                    readId(response)
            );
        }

        return response;
    }

    private void forceLegacyProgress(
            long componentId,
            int progress
    ) {

        ProjectComponent component =
                components.findById(componentId)
                        .orElseThrow();

        component.setProgress(progress);

        components.saveAndFlush(component);
    }

    private void forceLegacyApproval(
            long componentId
    ) {

        ProjectComponent component =
                components.findById(componentId)
                        .orElseThrow();

        component.setStatus(WorkStatus.APPROVED);

        components.saveAndFlush(component);
    }

    // ==========================================
    // TEST 01 — EMPTY PROJECT
    // ==========================================

    @Test
    void emptyProjectHasZeroProgress()
            throws Exception {

        assertProjectProgress(0);
    }

    // ==========================================
    // TEST 02 — EMPTY SECTION
    // ==========================================

    @Test
    void pendingSectionWithoutTasksHasZeroProgress()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        assertProgress(component, 0, 0, 0, 0);

        assertProjectProgress(0);
    }

    // ==========================================
    // TEST 03 — APPROVED EMPTY SECTION
    // ==========================================

    @Test
    void approvedSectionWithoutTasksHasFullProgress()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        submit(component, 201);

        changeComponentStatus(
                component,
                "Approved",
                200
        );

        assertProgress(component, 100, 0, 0, 0);

        assertFalse(
                flag(
                        getComponent(component),
                        "approvalConflict"
                )
        );

        assertProjectProgress(100);
    }

    // ==========================================
    // TEST 04 — NO COMPLETED TASKS
    // ==========================================

    @Test
    void unfinishedTasksProduceZeroProgress()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        createTask(component, "To Do");
        createTask(component, "In Progress");
        createTask(component, "Needs Clarification");

        assertProgress(component, 0, 3, 0, 3);
    }

    // ==========================================
    // TEST 05 — HALF COMPLETED
    // ==========================================

    @Test
    void oneOfTwoTasksProducesFiftyPercent()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        createTask(component, "Done");
        createTask(component, "To Do");

        assertProgress(component, 50, 2, 1, 1);
    }

    // ==========================================
    // TEST 06 — ROUNDING DOWN
    // ==========================================

    @Test
    void oneOfThreeTasksRoundsToThirtyThree()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        createTask(component, "Done");
        createTask(component, "To Do");
        createTask(component, "In Progress");

        assertProgress(component, 33, 3, 1, 2);
    }

    // ==========================================
    // TEST 07 — ROUNDING UP
    // ==========================================

    @Test
    void twoOfThreeTasksRoundsToSixtySeven()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        createTask(component, "Done");
        createTask(component, "Done");
        createTask(component, "To Do");

        assertProgress(component, 67, 3, 2, 1);
    }

    // ==========================================
    // TEST 08 — TASK COMPLETION
    // ==========================================

    @Test
    void completingTaskAutomaticallyUpdatesProgress()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        long task =
                createTask(component, "To Do");

        assertProgress(component, 0, 1, 0, 1);

        changeTaskStatus(task, "Done", 200);

        assertProgress(component, 100, 1, 1, 0);

        assertProjectProgress(0);
    }

    // ==========================================
    // TEST 09 — TASK REOPENING
    // ==========================================

    @Test
    void reopeningTaskReducesProgress()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        long task =
                createTask(component, "Done");

        assertProgress(component, 100, 1, 1, 0);

        changeTaskStatus(
                task,
                "In Progress",
                200
        );

        assertProgress(component, 0, 1, 0, 1);
    }

    // ==========================================
    // TEST 10 — ADDITIONAL WORK
    // ==========================================

    @Test
    void addingNewTaskRecalculatesProgress()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        createTask(component, "Done");

        assertProgress(component, 100, 1, 1, 0);

        createTask(component, "To Do");

        assertProgress(component, 50, 2, 1, 1);
    }

    // ==========================================
    // TEST 11 — ARCHIVE UNFINISHED TASK
    // ==========================================

    @Test
    void archivedUnfinishedTaskIsExcluded()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        createTask(component, "Done");

        long unfinished =
                createTask(component, "To Do");

        assertProgress(component, 50, 2, 1, 1);

        archiveTask(unfinished, 200);

        assertProgress(component, 100, 1, 1, 0);
    }

    // ==========================================
    // TEST 12 — ARCHIVE COMPLETED TASK
    // ==========================================

    @Test
    void archivedCompletedTaskIsExcluded()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        long completed =
                createTask(component, "Done");

        createTask(component, "To Do");

        archiveTask(completed, 200);

        assertProgress(component, 0, 1, 0, 1);
    }

    // ==========================================
    // TEST 13 — ARCHIVE SECTION
    // ==========================================

    @Test
    void archivedSectionDoesNotAffectProjectProgress()
            throws Exception {

        long first =
                createComponent("Chapter 1");

        long second =
                createComponent("Chapter 2");

        createTask(first, "Done");
        createTask(second, "To Do");

        assertProjectProgress(0);

        request(
                delete(componentPath(second)),
                null,
                200
        );

        assertProjectProgress(0);

        request(
                get(componentPath(second)),
                null,
                404
        );
    }

    // ==========================================
    // TEST 14 — PROJECT ISOLATION
    // ==========================================

    @Test
    void tasksFromOtherProjectsDoNotAffectProgress()
            throws Exception {

        long originalProject = projectId;

        long originalComponent =
                createComponent("Original Section");

        createTask(originalComponent, "Done");

        projectId = createProject();

        long otherComponent =
                createComponent("Other Section");

        createTask(otherComponent, "To Do");

        assertProjectProgress(0);

        request(
                post(projectPath() + "/tasks"),
                taskBody(originalComponent, "Done"),
                404
        );

        projectId = originalProject;

        assertProgress(
                originalComponent,
                100,
                1,
                1,
                0
        );

        assertProjectProgress(0);
    }

    // ==========================================
    // TEST 15 — EQUAL SECTION WEIGHT
    // ==========================================

    @Test
    void projectProgressRequiresApproval()
            throws Exception {

        long first =
                createComponent("Chapter 1");

        long second =
                createComponent("Chapter 2");

        createTask(first, "Done");

        createTask(second, "To Do");
        createTask(second, "To Do");
        createTask(second, "To Do");

        assertProgress(first, 100, 1, 1, 0);
        assertProgress(second, 0, 3, 0, 3);

        // Neither section has been approved.
        //
        // Weighted task completion:
        // 1 / 4 = 25.
        //
        // Project progress must be 0 until approval.

        assertProjectProgress(0);
    }

    // ==========================================
    // TEST 16 — PROJECT ROUNDING
    // ==========================================

    @Test
    void completedTasksDoNotCountAsApproval()
            throws Exception {

        long first =
                createComponent("Chapter 1");

        createComponent("Chapter 2");
        createComponent("Chapter 3");

        createTask(first, "Done");

        assertProjectProgress(0);
    }

    // ==========================================
    // TEST 17 — IGNORE MANUAL CREATE PROGRESS
    // ==========================================

    @Test
    void clientCannotSetManualProgressDuringCreation()
            throws Exception {

        String response = request(
                post(projectPath() + "/components"),
                componentBody("Chapter 1", 95),
                201
        );

        long component =
                readId(response);

        assertProgress(component, 0, 0, 0, 0);

        assertEquals(
                0,
                components.findById(component)
                        .orElseThrow()
                        .getProgress()
        );
    }

    // ==========================================
    // TEST 18 — IGNORE MANUAL UPDATE PROGRESS
    // ==========================================

    @Test
    void metadataUpdateCannotOverrideActualProgress()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        createTask(component, "Done");
        createTask(component, "To Do");

        forceLegacyProgress(component, 17);

        request(
                put(componentPath(component)),
                componentBody("Updated Chapter 1", 99),
                200
        );

        assertProgress(component, 50, 2, 1, 1);

        assertEquals(
                17,
                components.findById(component)
                        .orElseThrow()
                        .getProgress()
        );

        assertEquals(
                "Updated Chapter 1",
                text(
                        getComponent(component),
                        "name"
                )
        );
    }

    // ==========================================
    // TEST 19 — BLOCK INVALID APPROVAL
    // ==========================================

    @Test
    void approvalIsRejectedWithUnfinishedTasks()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        createTask(component, "To Do");

        submit(component, 201);

        changeComponentStatus(
                component,
                "Under Review",
                200
        );

        changeComponentStatus(
                component,
                "Approved",
                400
        );

        assertEquals(
                "Under Review",
                text(
                        getComponent(component),
                        "status"
                )
        );

        assertProgress(component, 0, 1, 0, 1);
    }

    // ==========================================
    // TEST 20 — ALLOW VALID APPROVAL
    // ==========================================

    @Test
    void approvalSucceedsWhenAllTasksAreComplete()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        createTask(component, "Done");

        forceLegacyProgress(component, 17);

        submit(component, 201);

        changeComponentStatus(
                component,
                "Approved",
                200
        );

        assertProgress(component, 100, 1, 1, 0);

        assertEquals(
                "Approved",
                text(
                        getComponent(component),
                        "status"
                )
        );

        assertEquals(
                17,
                components.findById(component)
                        .orElseThrow()
                        .getProgress()
        );
    }

    // ==========================================
    // TEST 21 — BLOCK NEW TASKS AFTER APPROVAL
    // ==========================================

    @Test
    void approvedSectionRejectsNewTasks()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        submit(component, 201);

        changeComponentStatus(
                component,
                "Approved",
                200
        );

        request(
                post(projectPath() + "/tasks"),
                taskBody(component, "To Do"),
                400
        );

        assertProgress(component, 100, 0, 0, 0);
    }

    // ==========================================
    // TEST 22 — BLOCK TASK REOPENING
    // ==========================================

    @Test
    void approvedSectionRejectsTaskReopening()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        long task =
                createTask(component, "Done");

        submit(component, 201);

        changeComponentStatus(
                component,
                "Approved",
                200
        );

        changeTaskStatus(
                task,
                "In Progress",
                400
        );

        assertProgress(component, 100, 1, 1, 0);
    }

    // ==========================================
    // TEST 23 — BLOCK TASK ARCHIVING
    // ==========================================

    @Test
    void approvedSectionRejectsTaskArchiving()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        long task =
                createTask(component, "Done");

        submit(component, 201);

        changeComponentStatus(
                component,
                "Approved",
                200
        );

        archiveTask(task, 400);

        assertProgress(component, 100, 1, 1, 0);
    }

    // ==========================================
    // TEST 24 — LEGACY APPROVAL CONFLICT
    // ==========================================

    @Test
    void legacyApprovedSectionReportsActualProgress()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        createTask(component, "Done");
        createTask(component, "To Do");

        forceLegacyProgress(component, 100);

        forceLegacyApproval(component);

        assertProgress(component, 50, 2, 1, 1);

        assertTrue(
                flag(
                        getComponent(component),
                        "approvalConflict"
                )
        );

        assertProjectProgress(0);
    }

    // ==========================================
    // TEST 25 — REPAIR LEGACY CONFLICT
    // ==========================================

    @Test
    void completingLegacyUnfinishedTaskClearsConflict()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        long task =
                createTask(component, "To Do");

        forceLegacyApproval(component);

        assertTrue(
                flag(
                        getComponent(component),
                        "approvalConflict"
                )
        );

        changeTaskStatus(task, "Done", 200);

        assertProgress(component, 100, 1, 1, 0);

        assertFalse(
                flag(
                        getComponent(component),
                        "approvalConflict"
                )
        );
    }

    // ==========================================
    // TEST 26 — FEEDBACK TASK INTEGRATION
    // ==========================================

    @Test
    void feedbackLinkedTasksContributeToSectionProgress()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        createTask(component, "Done");

        long feedback =
                createFeedback(component);

        // Feedback alone does not change progress.
        assertProgress(component, 100, 1, 1, 0);

        long task =
                createFeedbackTask(feedback);

        assertProgress(component, 50, 2, 1, 1);

        changeTaskStatus(task, "Done", 200);

        assertProgress(component, 100, 2, 2, 0);
    }

    // ==========================================
    // TEST 27 — INITIAL SUBMISSION
    // ==========================================

    @Test
    void initialSubmissionDoesNotForceFullProgress()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        createTask(component, "Done");
        createTask(component, "To Do");

        forceLegacyProgress(component, 17);

        submit(component, 201);

        assertEquals(
                "Submitted",
                text(
                        getComponent(component),
                        "status"
                )
        );

        assertProgress(component, 50, 2, 1, 1);

        assertEquals(
                17,
                components.findById(component)
                        .orElseThrow()
                        .getProgress()
        );
    }

    // ==========================================
    // TEST 28 — INVALID RESUBMISSION
    // ==========================================

    @Test
    void resubmissionIsBlockedWithUnfinishedTasks()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        submit(component, 201);

        changeComponentStatus(
                component,
                "For Revision",
                200
        );

        createTask(component, "To Do");

        changeComponentStatus(
                component,
                "Resubmitted",
                400
        );

        submit(component, 400);

        assertEquals(
                "For Revision",
                text(
                        getComponent(component),
                        "status"
                )
        );

        assertProgress(component, 0, 1, 0, 1);
    }

    // ==========================================
    // TEST 29 — VALID RESUBMISSION
    // ==========================================

    @Test
    void resubmissionSucceedsAfterTaskCompletion()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        submit(component, 201);

        changeComponentStatus(
                component,
                "For Revision",
                200
        );

        long task =
                createLatestSubmissionRevisionTask(component);

        changeTaskStatus(task, "Done", 200);

        submit(component, 201);

        assertEquals(
                "Resubmitted",
                text(
                        getComponent(component),
                        "status"
                )
        );

        assertProgress(component, 100, 1, 1, 0);
    }

    // ==========================================
    // TEST 30 — DUPLICATE SUBMISSION
    // ==========================================

    @Test
    void duplicateAndApprovedSubmissionsAreRejected()
            throws Exception {

        long component =
                createComponent("Chapter 1");

        submit(component, 201);

        submit(component, 400);

        changeComponentStatus(
                component,
                "Under Review",
                200
        );

        submit(component, 400);

        changeComponentStatus(
                component,
                "Approved",
                200
        );

        submit(component, 400);

        assertProgress(component, 100, 0, 0, 0);

        String submissions = request(
                get(projectPath() + "/submissions"),
                null,
                200
        );

        Number count = JsonPath.read(
                submissions,
                "$.length()"
        );

        assertEquals(1, count.intValue());
    }

    private String nextTaskTitle() {
        taskSequence++;

        return taskSequence == 1
                ? "Revision task"
                : "Revision task " + taskSequence;
    }


    // ==========================================
    // SUBMISSION CONCURRENCY HELPERS
    // ==========================================

    private record ConcurrentResponse(
            int status,
            String body
    ) {}

    private ConcurrentResponse performConcurrentRequest(
            MockHttpServletRequestBuilder builder,
            String body
    ) throws Exception {

        builder.session(session);

        if (body != null) {
            builder.contentType(MediaType.APPLICATION_JSON);
            builder.content(body);
        }

        var response = mvc.perform(
                builder.with(csrf())
        )
        .andReturn()
        .getResponse();

        return new ConcurrentResponse(
                response.getStatus(),
                response.getContentAsString()
        );
    }

    private List<ConcurrentResponse> runConcurrentWorkflow(
            Callable<ConcurrentResponse> first,
            Callable<ConcurrentResponse> second
    ) throws Exception {

        ExecutorService executor =
                Executors.newFixedThreadPool(2);

        CountDownLatch ready =
                new CountDownLatch(2);

        CountDownLatch start =
                new CountDownLatch(1);

        try {
            Future<ConcurrentResponse> firstFuture =
                    executor.submit(() -> {

                        ready.countDown();

                        if (!start.await(
                                10,
                                TimeUnit.SECONDS
                        )) {
                            throw new IllegalStateException(
                                    "First request start timed out."
                            );
                        }

                        return first.call();
                    });

            Future<ConcurrentResponse> secondFuture =
                    executor.submit(() -> {

                        ready.countDown();

                        if (!start.await(
                                10,
                                TimeUnit.SECONDS
                        )) {
                            throw new IllegalStateException(
                                    "Second request start timed out."
                            );
                        }

                        return second.call();
                    });

            assertTrue(
                    ready.await(10, TimeUnit.SECONDS),
                    "Concurrent requests were not ready."
            );

            start.countDown();

            return List.of(
                    firstFuture.get(30, TimeUnit.SECONDS),
                    secondFuture.get(30, TimeUnit.SECONDS)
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

    private ConcurrentResponse concurrentSubmit(
            long componentId,
            String reference
    ) throws Exception {

        return performConcurrentRequest(
                post(
                        componentPath(componentId)
                                + "/submissions"
                ),
                """
                {
                    "reference": "%s",
                    "notes": "Concurrent submission test"
                }
                """.formatted(reference)
        );
    }

    private ConcurrentResponse concurrentReview(
            long componentId,
            String reviewStatus
    ) throws Exception {

        assertNotNull(
                submissionIds.get(componentId),
                "Concurrent review requires a captured submission ID."
        );

        return performConcurrentRequest(
                patch(
                        componentPath(componentId)
                                + "/status"
                ),
                """
                {
                    "status": "%s",
                    "note": "External adviser review for concurrency testing.",
                    "expectedSubmissionId": %d,
                    "reviewerName": "External Academic Adviser"
                }
                """.formatted(
                        reviewStatus,
                        submissionIds.get(componentId)
                )
        );
    }

    private ConcurrentResponse concurrentReopenTask(
            long taskId
    ) throws Exception {

        return performConcurrentRequest(
                patch(taskPath(taskId) + "/status"),
                """
                {
                    "status": "To Do"
                }
                """
        );
    }

    private void assertOneSuccessOneRejected(
            List<ConcurrentResponse> responses,
            int successStatus
    ) {

        long successful = responses.stream()
                .filter(r -> r.status() == successStatus)
                .count();

        long rejected = responses.stream()
                .filter(r -> r.status() == 400)
                .count();

        assertEquals(
                1L,
                successful,
                responses.toString()
        );

        assertEquals(
                1L,
                rejected,
                responses.toString()
        );
    }

    private void assertSubmissionVersions(
            int expectedCount,
            String latestStatus
    ) throws Exception {

        String response = request(
                get(projectPath() + "/submissions"),
                null,
                200
        );

        List<Integer> versions = JsonPath.read(
                response,
                "$[*].version"
        );

        assertEquals(
                expectedCount,
                versions.size()
        );

        assertEquals(
                java.util.stream.IntStream
                        .rangeClosed(1, expectedCount)
                        .boxed()
                        .toList(),
                versions.stream()
                        .sorted()
                        .toList()
        );

        List<String> latestStatuses = JsonPath.read(
                response,
                "$[?(@.version == "
                        + expectedCount
                        + ")].status"
        );

        assertEquals(
                List.of(latestStatus),
                latestStatuses
        );
    }

    private void assertConcurrentSectionStatus(
            long componentId,
            String expectedStatus
    ) throws Exception {

        String actualStatus = JsonPath.read(
                getComponent(componentId),
                "$.status"
        );

        assertEquals(
                expectedStatus,
                actualStatus
        );
    }

    // ==========================================
    // SC01 - CONCURRENT INITIAL SUBMISSIONS
    // ==========================================

    @Test
    void concurrentInitialSubmissionsCreateOnlyOneVersion()
            throws Exception {

        long component = createComponent(
                "Concurrent initial submission"
        );

        List<ConcurrentResponse> responses =
                runConcurrentWorkflow(
                        () -> concurrentSubmit(
                                component,
                                "https://example.com/initial-a"
                        ),
                        () -> concurrentSubmit(
                                component,
                                "https://example.com/initial-b"
                        )
                );

        assertOneSuccessOneRejected(
                responses,
                201
        );

        assertConcurrentSectionStatus(
                component,
                "Submitted"
        );

        assertSubmissionVersions(
                1,
                "Submitted"
        );
    }

    // ==========================================
    // SC02 - CONCURRENT RESUBMISSIONS
    // ==========================================

    @Test
    void concurrentResubmissionsCreateOnlyOneNewVersion()
            throws Exception {

        long component = createComponent(
                "Concurrent resubmission"
        );

        submit(component, 201);

        changeComponentStatus(
                component,
                "For Revision",
                200
        );

        long task = createLatestSubmissionRevisionTask(component);

        changeTaskStatus(
                task,
                "Done",
                200
        );

        List<ConcurrentResponse> responses =
                runConcurrentWorkflow(
                        () -> concurrentSubmit(
                                component,
                                "https://example.com/revision-a"
                        ),
                        () -> concurrentSubmit(
                                component,
                                "https://example.com/revision-b"
                        )
                );

        assertOneSuccessOneRejected(
                responses,
                201
        );

        assertConcurrentSectionStatus(
                component,
                "Resubmitted"
        );

        assertSubmissionVersions(
                2,
                "Resubmitted"
        );

        assertProgress(
                component,
                100,
                1,
                1,
                0
        );
    }

    // ==========================================
    // SC03 - APPROVAL VS TASK CREATION
    // ==========================================

    @Test
    void approvalAndTaskCreationCannotConflict()
            throws Exception {

        long component = createComponent(
                "Approval versus task creation"
        );

        submit(component, 201);

        String newTask = taskBody(
                component,
                "To Do"
        );

        List<ConcurrentResponse> responses =
                runConcurrentWorkflow(
                        () -> concurrentReview(
                                component,
                                "Approved"
                        ),
                        () -> performConcurrentRequest(
                                post(projectPath() + "/tasks"),
                                newTask
                        )
                );

        int approvalStatus =
                responses.get(0).status();

        int creationStatus =
                responses.get(1).status();

        if (approvalStatus == 200) {

            assertEquals(400, creationStatus);

            assertConcurrentSectionStatus(
                    component,
                    "Approved"
            );

            assertSubmissionVersions(
                    1,
                    "Approved"
            );

            assertProgress(
                    component,
                    100,
                    0,
                    0,
                    0
            );

        } else {

            assertEquals(400, approvalStatus);
            assertEquals(201, creationStatus);

            assertConcurrentSectionStatus(
                    component,
                    "Submitted"
            );

            assertSubmissionVersions(
                    1,
                    "Submitted"
            );

            assertProgress(
                    component,
                    0,
                    1,
                    0,
                    1
            );
        }
    }

    // ==========================================
    // SC04 - APPROVAL VS TASK REOPENING
    // ==========================================

    @Test
    void approvalAndTaskReopeningCannotConflict()
            throws Exception {

        long component = createComponent(
                "Approval versus reopening"
        );

        long task = createTask(
                component,
                "To Do"
        );

        changeTaskStatus(
                task,
                "Done",
                200
        );

        submit(component, 201);

        List<ConcurrentResponse> responses =
                runConcurrentWorkflow(
                        () -> concurrentReview(
                                component,
                                "Approved"
                        ),
                        () -> concurrentReopenTask(task)
                );

        assertOneSuccessOneRejected(
                responses,
                200
        );

        if (responses.get(0).status() == 200) {

            assertConcurrentSectionStatus(
                    component,
                    "Approved"
            );

            assertSubmissionVersions(
                    1,
                    "Approved"
            );

            assertProgress(
                    component,
                    100,
                    1,
                    1,
                    0
            );

        } else {

            assertConcurrentSectionStatus(
                    component,
                    "Submitted"
            );

            assertSubmissionVersions(
                    1,
                    "Submitted"
            );

            assertProgress(
                    component,
                    0,
                    1,
                    0,
                    1
            );
        }
    }

    // ==========================================
    // SC05 - RESUBMISSION VS TASK REOPENING
    // ==========================================

    @Test
    void resubmissionAndTaskReopeningRemainConsistent()
            throws Exception {

        long component = createComponent(
                "Resubmission versus reopening"
        );

        submit(component, 201);

        changeComponentStatus(
                component,
                "For Revision",
                200
        );

        long task = createTask(
                component,
                "To Do"
        );

        changeTaskStatus(
                task,
                "Done",
                200
        );

        List<ConcurrentResponse> responses =
                runConcurrentWorkflow(
                        () -> concurrentSubmit(
                                component,
                                "https://example.com/revised"
                        ),
                        () -> concurrentReopenTask(task)
                );

        int submissionStatus =
                responses.get(0).status();

        int reopeningStatus =
                responses.get(1).status();

        assertEquals(
                200,
                reopeningStatus,
                responses.toString()
        );

        if (submissionStatus == 201) {

            // Resubmission committed first.
            // Reopening afterward is permitted.

            assertConcurrentSectionStatus(
                    component,
                    "Resubmitted"
            );

            assertSubmissionVersions(
                    2,
                    "Resubmitted"
            );

        } else {

            // Reopening committed first.
            // Resubmission must be rejected.

            assertEquals(400, submissionStatus);

            assertConcurrentSectionStatus(
                    component,
                    "For Revision"
            );

            assertSubmissionVersions(
                    1,
                    "For Revision"
            );
        }

        assertProgress(
                component,
                0,
                1,
                0,
                1
        );
    }

    // ==========================================
    // SC06 - CONFLICTING REVIEW DECISIONS
    // ==========================================

    @Test
    void concurrentConflictingReviewsRemainConsistent()
            throws Exception {

        long component = createComponent(
                "Conflicting review decisions"
        );

        submit(component, 201);

        List<ConcurrentResponse> responses =
                runConcurrentWorkflow(
                        () -> concurrentReview(
                                component,
                                "Approved"
                        ),
                        () -> concurrentReview(
                                component,
                                "For Revision"
                        )
                );

        assertOneSuccessOneRejected(
                responses,
                200
        );

        String expectedStatus =
                responses.get(0).status() == 200
                        ? "Approved"
                        : "For Revision";

        assertConcurrentSectionStatus(
                component,
                expectedStatus
        );

        assertSubmissionVersions(
                1,
                expectedStatus
        );
    }

    // ==========================================
    // SC07 - SUBMISSION VS METADATA UPDATE
    // ==========================================

    @Test
    void submissionAndMetadataUpdatePreserveBothChanges()
            throws Exception {

        long component = createComponent(
                "Original section name"
        );

        String metadata = componentBody(
                "Updated section name",
                0
        );

        List<ConcurrentResponse> responses =
                runConcurrentWorkflow(
                        () -> concurrentSubmit(
                                component,
                                "https://example.com/metadata-test"
                        ),
                        () -> performConcurrentRequest(
                                put(componentPath(component)),
                                metadata
                        )
                );

        assertEquals(
                201,
                responses.get(0).status(),
                responses.toString()
        );

        assertEquals(
                200,
                responses.get(1).status(),
                responses.toString()
        );

        assertConcurrentSectionStatus(
                component,
                "Submitted"
        );

        String actualName = JsonPath.read(
                getComponent(component),
                "$.name"
        );

        assertEquals(
                "Updated section name",
                actualName
        );

        assertSubmissionVersions(
                1,
                "Submitted"
        );
    }

    // ==========================================
    // SC08 - SUBMISSION VS SECTION ARCHIVAL
    // ==========================================

    @Test
    void submissionAndSectionArchivalRemainConsistent()
            throws Exception {

        long component = createComponent(
                "Submission versus archival"
        );

        List<ConcurrentResponse> responses =
                runConcurrentWorkflow(
                        () -> concurrentSubmit(
                                component,
                                "https://example.com/archive-test"
                        ),
                        () -> performConcurrentRequest(
                                delete(componentPath(component)),
                                null
                        )
                );

        int submissionStatus =
                responses.get(0).status();

        int archiveStatus =
                responses.get(1).status();

        assertEquals(
                200,
                archiveStatus,
                responses.toString()
        );

        assertTrue(
                components.findById(component)
                        .orElseThrow()
                        .isArchived()
        );

        request(
                get(componentPath(component)),
                null,
                404
        );

        if (submissionStatus == 201) {

            assertSubmissionVersions(
                    1,
                    "Submitted"
            );

        } else {

            assertEquals(
                    404,
                    submissionStatus,
                    responses.toString()
            );

            String response = request(
                    get(projectPath() + "/submissions"),
                    null,
                    200
            );

            Number count = JsonPath.read(
                    response,
                    "$.length()"
            );

            assertEquals(
                    0,
                    count.intValue()
            );
        }
    }

}
