
package com.csit321g1.ana.aura;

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
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class FeedbackLifecycleApiTests {

    @Autowired
    WebApplicationContext context;

    private MockMvc mvc;
    private MockHttpSession session;

    private long projectId;
    private int taskSequence;
    private long componentId;

    private static final String PASSWORD =
            "LifecycleTest123!";

    // ==========================================
    // SETUP
    // ==========================================

    @BeforeEach
    void setUp() throws Exception {

        mvc = MockMvcBuilders
                .webAppContextSetup(context)
                .apply(springSecurity())
                .build();

        session = null;
        taskSequence = 0;

        String suffix = UUID.randomUUID().toString();

        String email =
                "lifecycle-" + suffix + "@example.com";

        request(
                post("/api/auth/register"),
                """
                {
                    "fullName": "Lifecycle Test Student",
                    "studentId": "%s",
                    "email": "%s",
                    "course": "BSIT",
                    "password": "%s"
                }
                """.formatted(
                        "LC-" + suffix.substring(0, 12),
                        email,
                        PASSWORD
                ),
                200
        );

        session = (MockHttpSession) mvc.perform(
                post("/api/auth/login")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                                """
                                {
                                    "identifier": "%s",
                                    "password": "%s"
                                }
                                """.formatted(email, PASSWORD)
                        )
        )
        .andExpect(status().isOk())
        .andReturn()
        .getRequest()
        .getSession(false);

        assertNotNull(session);

        projectId = createProject();

        componentId = createComponent(
                projectId,
                "Chapter 2"
        );
    }

    // ==========================================
    // HTTP AND JSON HELPERS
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

    private long id(String response) {
        return number(response, "$.id");
    }

    private long number(
            String response,
            String path
    ) {
        Number value = JsonPath.read(response, path);
        return value.longValue();
    }

    private String text(
            String response,
            String path
    ) {
        return JsonPath.read(response, path);
    }

    private Object value(
            String response,
            String path
    ) {
        return JsonPath.read(response, path);
    }

    private int size(
            String response,
            String path
    ) {
        List<?> values = JsonPath.read(response, path);
        return values.size();
    }

    private String projectPath() {
        return "/api/projects/" + projectId;
    }

    private String feedbackPath(long feedbackId) {
        return projectPath() + "/feedback/" + feedbackId;
    }

    private String taskPath(long taskId) {
        return projectPath() + "/tasks/" + taskId;
    }

    // ==========================================
    // FIXTURE CREATION
    // ==========================================

    private long createProject() throws Exception {

        return id(request(
                post("/api/projects"),
                """
                {
                    "title": "Feedback Lifecycle Test",
                    "type": "Capstone",
                    "description": "Lifecycle integration testing",
                    "subjectSection": "CSIT321-G1",
                    "semester": "2026-2027"
                }
                """,
                201
        ));
    }

    private long createComponent(
            long pid,
            String name
    ) throws Exception {

        return id(request(
                post("/api/projects/" + pid + "/components"),
                """
                {
                    "name": "%s",
                    "type": "Chapter",
                    "description": "Academic section",
                    "dueDate": "%s"
                }
                """.formatted(
                        name,
                        LocalDate.now().plusDays(30)
                ),
                201
        ));
    }

    private String feedbackBody(
            long cid,
            String instructions
    ) {

        return """
                {
                    "componentId": %d,
                    "type": "Feedback",
                    "text": "%s",
                    "givenBy": "Research Adviser"
                }
                """.formatted(cid, instructions);
    }

    private long createFeedback() throws Exception {

        return id(request(
                post(projectPath() + "/feedback"),
                feedbackBody(
                        componentId,
                        "Organize related literature by theme."
                ),
                201
        ));
    }

    private String getFeedback(
            long feedbackId
    ) throws Exception {

        return request(
                get(feedbackPath(feedbackId)),
                null,
                200
        );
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

    private String getComponent() throws Exception {

        return request(
                get(projectPath()
                        + "/components/"
                        + componentId),
                null,
                200
        );
    }

    private String revise(
            long feedbackId,
            String instructions,
            int expectedStatus
    ) throws Exception {

        return request(
                post(feedbackPath(feedbackId) + "/revise"),
                """
                {
                    "text": "%s",
                    "reason": "Updated adviser instructions"
                }
                """.formatted(instructions),
                expectedStatus
        );
    }

    private long createVersion(
            long feedbackId
    ) throws Exception {

        String response = revise(
                feedbackId,
                "Organize literature and identify research gaps.",
                201
        );

        return number(response, "$.feedback.id");
    }

    private String feedbackStatus(
            long feedbackId,
            String newStatus,
            int expectedStatus
    ) throws Exception {

        return request(
                patch(feedbackPath(feedbackId) + "/status"),
                """
                {
                    "status": "%s"
                }
                """.formatted(newStatus),
                expectedStatus
        );
    }

    private String linkedTaskBody(String taskStatus) {

        return """
                {
                    "title": "%s",
                    "description": "Address adviser instructions",
                    "status": "%s",
                    "priority": "Medium"
                }
                """.formatted(nextTaskTitle(), taskStatus);
    }

    private long createLinkedTask(
            long feedbackId,
            String taskStatus
    ) throws Exception {

        return id(request(
                post(feedbackPath(feedbackId) + "/tasks"),
                linkedTaskBody(taskStatus),
                201
        ));
    }

    private String taskStatus(
            long taskId,
            String newStatus,
            int expectedStatus
    ) throws Exception {

        return request(
                patch(taskPath(taskId) + "/status"),
                """
                {
                    "status": "%s"
                }
                """.formatted(newStatus),
                expectedStatus
        );
    }

    // ==========================================
    // FEEDBACK CREATION
    // ==========================================

    @Test
    void createsOpenFeedbackVersionOne() throws Exception {

        long feedbackId = createFeedback();

        String result = getFeedback(feedbackId);

        assertEquals(
                "Open",
                text(result, "$.feedback.status")
        );

        assertEquals(
                1,
                number(result, "$.feedback.version")
        );

        assertEquals(
                componentId,
                number(result, "$.feedback.componentId")
        );

        assertEquals(
                projectId,
                number(result, "$.feedback.projectId")
        );

        assertEquals(
                0,
                number(result, "$.feedback.totalTaskCount")
        );
    }

    @Test
    void rejectsBlankFeedback() throws Exception {

        request(
                post(projectPath() + "/feedback"),
                feedbackBody(componentId, "   "),
                400
        );

        String result = request(
                get(projectPath() + "/feedback"),
                null,
                200
        );

        assertEquals(0, size(result, "$"));
    }

    @Test
    void clarificationPreservesOriginalFeedback()
            throws Exception {

        long original = createFeedback();

        String result = request(
                post(projectPath() + "/feedback"),
                """
                {
                    "componentId": %d,
                    "text": "Which themes should be prioritized?",
                    "clarifiesFeedbackId": %d
                }
                """.formatted(componentId, original),
                201
        );

        assertEquals(
                "Clarification",
                text(result, "$.type")
        );

        assertEquals(
                original,
                number(result, "$.clarifiesFeedbackId")
        );
    }

    @Test
    void rejectsClarificationFromDifferentSection()
            throws Exception {

        long original = createFeedback();

        long anotherSection = createComponent(
                projectId,
                "Chapter 3"
        );

        request(
                post(projectPath() + "/feedback"),
                """
                {
                    "componentId": %d,
                    "text": "Unrelated clarification",
                    "clarifiesFeedbackId": %d
                }
                """.formatted(anotherSection, original),
                400
        );
    }

    // ==========================================
    // RESOLUTION AND REOPENING
    // ==========================================

    @Test
    void resolvesFeedbackWithoutLinkedTasks()
            throws Exception {

        long feedbackId = createFeedback();

        String result = feedbackStatus(
                feedbackId,
                "Resolved",
                200
        );

        assertEquals(
                "Resolved",
                text(result, "$.status")
        );

        assertNotNull(
                value(result, "$.resolvedAt")
        );
    }

    @Test
    void rejectsResolutionWithUnfinishedTask()
            throws Exception {

        long feedbackId = createFeedback();

        createLinkedTask(feedbackId, "To Do");

        feedbackStatus(feedbackId, "Resolved", 400);

        assertEquals(
                "Open",
                text(
                        getFeedback(feedbackId),
                        "$.feedback.status"
                )
        );
    }

    @Test
    void completionDoesNotAutomaticallyResolveFeedback()
            throws Exception {

        long feedbackId = createFeedback();

        long taskId = createLinkedTask(
                feedbackId,
                "To Do"
        );

        taskStatus(taskId, "Done", 200);

        String result = getFeedback(feedbackId);

        assertEquals(
                "Open",
                text(result, "$.feedback.status")
        );

        assertEquals(
                0,
                number(result, "$.feedback.openTaskCount")
        );
    }

    @Test
    void resolvesFeedbackAfterAllTasksAreCompleted()
            throws Exception {

        long feedbackId = createFeedback();

        long first = createLinkedTask(
                feedbackId,
                "To Do"
        );

        long second = createLinkedTask(
                feedbackId,
                "In Progress"
        );

        taskStatus(first, "Done", 200);

        feedbackStatus(feedbackId, "Resolved", 400);

        taskStatus(second, "Done", 200);

        String result = feedbackStatus(
                feedbackId,
                "Resolved",
                200
        );

        assertEquals(
                "Resolved",
                text(result, "$.status")
        );

        assertEquals(
                0,
                number(result, "$.openTaskCount")
        );
    }

    @Test
    void reopeningClearsResolutionTimestamp()
            throws Exception {

        long feedbackId = createFeedback();

        feedbackStatus(feedbackId, "Resolved", 200);

        String result = feedbackStatus(
                feedbackId,
                "Open",
                200
        );

        assertEquals(
                "Open",
                text(result, "$.status")
        );

        assertNull(value(result, "$.resolvedAt"));
    }

    @Test
    void rejectsManualSupersededStatus()
            throws Exception {

        long feedbackId = createFeedback();

        feedbackStatus(
                feedbackId,
                "Superseded",
                400
        );

        assertEquals(
                "Open",
                text(
                        getFeedback(feedbackId),
                        "$.feedback.status"
                )
        );
    }

    // ==========================================
    // VERSION HISTORY
    // ==========================================

    @Test
    void revisingCreatesNewVersion()
            throws Exception {

        long original = createFeedback();

        long latest = createVersion(original);

        assertNotEquals(original, latest);

        String result = getFeedback(latest);

        assertEquals(
                2,
                number(result, "$.feedback.version")
        );

        assertEquals(
                original,
                number(result, "$.feedback.previousFeedbackId")
        );

        assertEquals(
                "Open",
                text(result, "$.feedback.status")
        );

        assertEquals(
                2,
                size(result, "$.versions")
        );
    }

    @Test
    void preservesOriginalInstructions()
            throws Exception {

        long original = createFeedback();

        long latest = createVersion(original);

        String old = getFeedback(original);

        assertEquals(
                "Superseded",
                text(old, "$.feedback.status")
        );

        assertEquals(
                "Organize related literature by theme.",
                text(old, "$.feedback.text")
        );

        assertEquals(
                latest,
                number(old, "$.feedback.supersededById")
        );
    }

    @Test
    void rejectsIdenticalInstructions()
            throws Exception {

        long original = createFeedback();

        revise(
                original,
                "Organize related literature by theme.",
                400
        );

        assertEquals(
                1,
                size(getFeedback(original), "$.versions")
        );
    }

    @Test
    void rejectsRevisingSupersededFeedback()
            throws Exception {

        long original = createFeedback();

        createVersion(original);

        revise(
                original,
                "Attempt to change historical instructions.",
                400
        );

        assertEquals(
                2,
                size(getFeedback(original), "$.versions")
        );
    }

    @Test
    void rejectsRepliesToSupersededFeedback()
            throws Exception {

        long original = createFeedback();

        createVersion(original);

        request(
                post(feedbackPath(original) + "/replies"),
                """
                {
                    "text": "Attempted historical reply"
                }
                """,
                400
        );

        assertEquals(
                0,
                size(getFeedback(original), "$.replies")
        );
    }

    @Test
    void rejectsStatusChangeOnSupersededFeedback()
            throws Exception {

        long original = createFeedback();

        createVersion(original);

        feedbackStatus(original, "Open", 400);

        assertEquals(
                "Superseded",
                text(
                        getFeedback(original),
                        "$.feedback.status"
                )
        );
    }

    // ==========================================
    // FEEDBACK AND TASK RELATIONSHIPS
    // ==========================================

    @Test
    void linkedTaskPreservesProjectSectionAndFeedback()
            throws Exception {

        long feedbackId = createFeedback();

        long taskId = createLinkedTask(
                feedbackId,
                "To Do"
        );

        String result = getTask(taskId);

        assertEquals(
                projectId,
                number(result, "$.projectId")
        );

        assertEquals(
                componentId,
                number(result, "$.componentId")
        );

        assertEquals(
                feedbackId,
                number(result, "$.feedbackId")
        );
    }

    @Test
    void resolvedFeedbackRejectsNewLinkedTask()
            throws Exception {

        long feedbackId = createFeedback();

        feedbackStatus(feedbackId, "Resolved", 200);

        request(
                post(feedbackPath(feedbackId) + "/tasks"),
                linkedTaskBody("To Do"),
                400
        );

        assertEquals(
                0,
                size(getFeedback(feedbackId), "$.tasks")
        );
    }

    @Test
    void reopenedFeedbackAcceptsNewLinkedTask()
            throws Exception {

        long feedbackId = createFeedback();

        feedbackStatus(feedbackId, "Resolved", 200);

        feedbackStatus(feedbackId, "Open", 200);

        createLinkedTask(feedbackId, "To Do");

        assertEquals(
                1,
                number(
                        getFeedback(feedbackId),
                        "$.feedback.openTaskCount"
                )
        );
    }

    @Test
    void supersededFeedbackRejectsNewLinkedTask()
            throws Exception {

        long original = createFeedback();

        createVersion(original);

        request(
                post(feedbackPath(original) + "/tasks"),
                linkedTaskBody("To Do"),
                400
        );
    }

    @Test
    void rejectsTaskWithMismatchedSection()
            throws Exception {

        long feedbackId = createFeedback();

        long otherSection = createComponent(
                projectId,
                "Chapter 3"
        );

        request(
                post(feedbackPath(feedbackId) + "/tasks"),
                """
                {
                    "componentId": %d,
                    "title": "Incorrect section task"
                }
                """.formatted(otherSection),
                400
        );

        assertEquals(
                0,
                size(getFeedback(feedbackId), "$.tasks")
        );
    }

    @Test
    void rejectsConflictingFeedbackIds()
            throws Exception {

        long first = createFeedback();

        long second = createFeedback();

        request(
                post(feedbackPath(first) + "/tasks"),
                """
                {
                    "feedbackId": %d,
                    "title": "Conflicting feedback task"
                }
                """.formatted(second),
                400
        );
    }

    // ==========================================
    // TASK STATUS AND TIMESTAMPS
    // ==========================================

    @Test
    void completedTaskHasCompletionTimestamp()
            throws Exception {

        long feedbackId = createFeedback();

        long taskId = createLinkedTask(
                feedbackId,
                "Done"
        );

        String result = getTask(taskId);

        assertEquals(
                "Done",
                text(result, "$.status")
        );

        assertNotNull(
                value(result, "$.completedAt")
        );
    }

    @Test
    void reopeningTaskClearsCompletionTimestamp()
            throws Exception {

        long feedbackId = createFeedback();

        long taskId = createLinkedTask(
                feedbackId,
                "Done"
        );

        String result = taskStatus(
                taskId,
                "To Do",
                200
        );

        assertEquals(
                "To Do",
                text(result, "$.status")
        );

        assertNull(
                value(result, "$.completedAt")
        );
    }

    @Test
    void needsClarificationIsAnUnfinishedTaskStatus()
            throws Exception {

        long feedbackId = createFeedback();

        long taskId = createLinkedTask(
                feedbackId,
                "To Do"
        );

        String result = taskStatus(
                taskId,
                "Needs Clarification",
                200
        );

        assertEquals(
                "Needs Clarification",
                text(result, "$.status")
        );

        assertNull(
                value(result, "$.completedAt")
        );

        feedbackStatus(feedbackId, "Resolved", 400);

        assertEquals(
                0,
                number(getComponent(), "$.progress")
        );

        assertEquals(
                1,
                number(
                        getFeedback(feedbackId),
                        "$.feedback.openTaskCount"
                )
        );
    }



    // ==========================================
    // ADVANCED VERSION SYNCHRONIZATION
    // ==========================================

    @Test
    void historicalTaskRetainsOriginalFeedbackId()
            throws Exception {

        long original = createFeedback();
        long task = createLinkedTask(original, "To Do");
        long latest = createVersion(original);

        assertNotEquals(original, latest);

        assertEquals(
                original,
                number(getTask(task), "$.feedbackId")
        );

        assertEquals(
                componentId,
                number(getTask(task), "$.componentId")
        );
    }

    @Test
    void latestVersionIncludesHistoricalLinkedTasks()
            throws Exception {

        long original = createFeedback();

        createLinkedTask(original, "To Do");

        long latest = createVersion(original);

        createLinkedTask(latest, "Done");

        String result = getFeedback(latest);

        assertEquals(
                2,
                number(result, "$.feedback.totalTaskCount")
        );

        assertEquals(
                1,
                number(result, "$.feedback.openTaskCount")
        );
    }

    @Test
    void historicalUnfinishedTaskBlocksLatestResolution()
            throws Exception {

        long original = createFeedback();

        long task = createLinkedTask(original, "To Do");

        long latest = createVersion(original);

        feedbackStatus(latest, "Resolved", 400);

        taskStatus(task, "Done", 200);

        feedbackStatus(latest, "Resolved", 200);

        assertEquals(
                "Resolved",
                text(
                        getFeedback(latest),
                        "$.feedback.status"
                )
        );
    }

    @Test
    void supportsThreeFeedbackVersions()
            throws Exception {

        long first = createFeedback();

        long second = createVersion(first);

        String result = revise(
                second,
                "Include recent studies and research gaps.",
                201
        );

        long third = number(result, "$.feedback.id");

        assertEquals(
                3,
                number(result, "$.feedback.version")
        );

        assertEquals(
                3,
                size(result, "$.versions")
        );

        assertEquals(
                second,
                number(result, "$.feedback.previousFeedbackId")
        );

        assertEquals(
                "Superseded",
                text(getFeedback(first), "$.feedback.status")
        );

        assertEquals(
                "Superseded",
                text(getFeedback(second), "$.feedback.status")
        );

        assertEquals(
                "Open",
                text(getFeedback(third), "$.feedback.status")
        );
    }

    @Test
    void feedbackListHidesSupersededVersionsByDefault()
            throws Exception {

        long original = createFeedback();

        long latest = createVersion(original);

        String active = request(
                get(projectPath() + "/feedback"),
                null,
                200
        );

        assertEquals(1, size(active, "$"));

        assertEquals(
                latest,
                number(active, "$[0].id")
        );

        String all = request(
                get(projectPath() + "/feedback")
                        .param("includeSuperseded", "true"),
                null,
                200
        );

        assertEquals(2, size(all, "$"));
    }

    // ==========================================
    // AUTOMATIC FEEDBACK REOPENING
    // ==========================================

    @Test
    void reopeningTaskAutomaticallyReopensFeedback()
            throws Exception {

        long feedback = createFeedback();

        long task = createLinkedTask(feedback, "Done");

        feedbackStatus(feedback, "Resolved", 200);

        taskStatus(task, "To Do", 200);

        String result = getFeedback(feedback);

        assertEquals(
                "Open",
                text(result, "$.feedback.status")
        );

        assertNull(
                value(result, "$.feedback.resolvedAt")
        );
    }

    @Test
    void reopeningHistoricalTaskReopensLatestVersion()
            throws Exception {

        long original = createFeedback();

        long task = createLinkedTask(original, "Done");

        long latest = createVersion(original);

        feedbackStatus(latest, "Resolved", 200);

        taskStatus(task, "In Progress", 200);

        assertEquals(
                "Open",
                text(getFeedback(latest), "$.feedback.status")
        );

        assertEquals(
                "Superseded",
                text(getFeedback(original), "$.feedback.status")
        );

        assertEquals(
                original,
                number(getTask(task), "$.feedbackId")
        );

        assertNull(
                value(
                        getFeedback(latest),
                        "$.feedback.resolvedAt"
                )
        );
    }

    @Test
    void reopeningGeneralTaskDoesNotReopenFeedback()
            throws Exception {

        long feedback = createFeedback();

        feedbackStatus(feedback, "Resolved", 200);

        long task = id(request(
                post(projectPath() + "/tasks"),
                """
                {
                    "componentId": %d,
                    "title": "General formatting task",
                    "status": "Done",
                    "priority": "Medium"
                }
                """.formatted(componentId),
                201
        ));

        taskStatus(task, "To Do", 200);

        assertEquals(
                "Resolved",
                text(getFeedback(feedback), "$.feedback.status")
        );
    }

    @Test
    void reopeningTaskDoesNotAffectUnrelatedFeedback()
            throws Exception {

        long first = createFeedback();
        long second = createFeedback();

        long task = createLinkedTask(first, "Done");

        feedbackStatus(first, "Resolved", 200);
        feedbackStatus(second, "Resolved", 200);

        taskStatus(task, "Needs Clarification", 200);

        assertEquals(
                "Open",
                text(getFeedback(first), "$.feedback.status")
        );

        assertEquals(
                "Resolved",
                text(getFeedback(second), "$.feedback.status")
        );
    }

    // ==========================================
    // TASK METADATA AND TIMESTAMP INTEGRITY
    // ==========================================

    @Test
    void repeatedCompletionPreservesTimestamp()
            throws Exception {

        long feedback = createFeedback();

        long task = createLinkedTask(feedback, "Done");

        Object before = value(
                getTask(task),
                "$.completedAt"
        );

        assertNotNull(before);

        taskStatus(task, "Done", 200);

        assertEquals(
                before,
                value(getTask(task), "$.completedAt")
        );
    }

    
    @Test
    void metadataUpdatePreservesStatusAndRelationships()
            throws Exception {

        long feedback = createFeedback();

        long task = createLinkedTask(feedback, "Done");

        long otherSection = createComponent(
                projectId,
                "Chapter 4"
        );

        long otherFeedback = createFeedback();

        Object completedAt = value(
                getTask(task),
                "$.completedAt"
        );

        assertNotNull(completedAt);

        // Reject attempts to change the original section.
        request(
                put(taskPath(task)),
                """
                {
                    "title": "Invalid section update",
                    "componentId": %d,
                    "priority": "Medium"
                }
                """.formatted(otherSection),
                400
        );

        // Reject attempts to change the original feedback.
        request(
                put(taskPath(task)),
                """
                {
                    "title": "Invalid feedback update",
                    "feedbackId": %d,
                    "priority": "Medium"
                }
                """.formatted(otherFeedback),
                400
        );

        // Verify rejected requests did not modify the task.
        String unchanged = getTask(task);

        assertEquals(
                "Revise related literature",
                text(unchanged, "$.title")
        );

        assertEquals(
                componentId,
                number(unchanged, "$.componentId")
        );

        assertEquals(
                feedback,
                number(unchanged, "$.feedbackId")
        );

        assertEquals(
                "Done",
                text(unchanged, "$.status")
        );

        assertEquals(
                completedAt,
                value(unchanged, "$.completedAt")
        );

        // Perform a valid metadata update.
        // Status must remain unchanged even when supplied.
        String result = request(
                put(taskPath(task)),
                """
                {
                    "title": "Updated revision task title",
                    "description": "Updated metadata",
                    "componentId": %d,
                    "feedbackId": %d,
                    "status": "To Do",
                    "priority": "Medium"
                }
                """.formatted(componentId, feedback),
                200
        );

        assertEquals(
                "Updated revision task title",
                text(result, "$.title")
        );

        assertEquals(
                "Updated metadata",
                text(result, "$.description")
        );

        assertEquals(
                "Done",
                text(result, "$.status")
        );

        assertEquals(
                completedAt,
                value(result, "$.completedAt")
        );

        assertEquals(
                componentId,
                number(result, "$.componentId")
        );

        assertEquals(
                feedback,
                number(result, "$.feedbackId")
        );

        // Verify the changes were persisted.
        String persisted = getTask(task);

        assertEquals(
                "Updated revision task title",
                text(persisted, "$.title")
        );

        assertEquals(
                "Done",
                text(persisted, "$.status")
        );

        assertEquals(
                completedAt,
                value(persisted, "$.completedAt")
        );
    }


    // ==========================================
    // REVISION HISTORY INTEGRITY
    // ==========================================

    @Test
    void revisionPreservesExplicitRelationships()
            throws Exception {

        long feedback = createFeedback();

        long task = createLinkedTask(feedback, "Done");

        String result = request(
                post(projectPath() + "/revisions"),
                """
                {
                    "componentId": %d,
                    "feedbackId": %d,
                    "taskId": %d,
                    "summary": "Reorganized literature by theme."
                }
                """.formatted(componentId, feedback, task),
                201
        );

        assertEquals(
                componentId,
                number(result, "$.componentId")
        );

        assertEquals(
                feedback,
                number(result, "$.feedbackId")
        );

        assertEquals(
                task,
                number(result, "$.taskId")
        );

        assertEquals(
                "Revision",
                text(result, "$.type")
        );
    }

    @Test
    void taskOnlyRevisionDerivesOriginalFeedback()
            throws Exception {

        long feedback = createFeedback();

        long task = createLinkedTask(feedback, "Done");

        String result = request(
                post(projectPath() + "/revisions"),
                """
                {
                    "taskId": %d,
                    "summary": "Completed the literature revision."
                }
                """.formatted(task),
                201
        );

        assertEquals(
                feedback,
                number(result, "$.feedbackId")
        );

        assertEquals(
                componentId,
                number(result, "$.componentId")
        );

        assertEquals(
                task,
                number(result, "$.taskId")
        );
    }

    @Test
    void recordsRevisionAgainstSupersededFeedback()
            throws Exception {

        long original = createFeedback();

        long task = createLinkedTask(original, "Done");

        createVersion(original);

        String result = request(
                post(projectPath() + "/revisions"),
                """
                {
                    "feedbackId": %d,
                    "taskId": %d,
                    "summary": "Documented work on original instructions."
                }
                """.formatted(original, task),
                201
        );

        assertEquals(
                original,
                number(result, "$.feedbackId")
        );

        assertEquals(
                task,
                number(result, "$.taskId")
        );

        assertEquals(
                "Superseded",
                text(
                        getFeedback(original),
                        "$.feedback.status"
                )
        );
    }

    @Test
    void rejectsRevisionWithConflictingFeedbackAndTask()
            throws Exception {

        long first = createFeedback();
        long second = createFeedback();

        long task = createLinkedTask(first, "Done");

        request(
                post(projectPath() + "/revisions"),
                """
                {
                    "feedbackId": %d,
                    "taskId": %d,
                    "summary": "Invalid feedback relationship."
                }
                """.formatted(second, task),
                400
        );

        String history = request(
                get(projectPath() + "/history")
                        .param("type", "Revision"),
                null,
                200
        );

        assertEquals(0, size(history, "$"));
    }

    @Test
    void rejectsRevisionWithoutAnyRelationship()
            throws Exception {

        request(
                post(projectPath() + "/revisions"),
                """
                {
                    "summary": "Revision without a section or task."
                }
                """,
                400
        );

        String history = request(
                get(projectPath() + "/history")
                        .param("type", "Revision"),
                null,
                200
        );

        assertEquals(0, size(history, "$"));
    }

    // ==========================================
    // PROJECT ISOLATION
    // ==========================================

    @Test
    void rejectsFeedbackOnAnotherProjectsSection()
            throws Exception {

        long otherProject = createProject();

        long foreignSection = createComponent(
                otherProject,
                "Foreign Chapter"
        );

        request(
                post(projectPath() + "/feedback"),
                feedbackBody(
                        foreignSection,
                        "Invalid cross-project feedback."
                ),
                404
        );

        String result = request(
                get(projectPath() + "/feedback"),
                null,
                200
        );

        assertEquals(0, size(result, "$"));
    }

    @Test
    void rejectsTaskCreationUsingForeignFeedback()
            throws Exception {

        long otherProject = createProject();

        long foreignSection = createComponent(
                otherProject,
                "Foreign Chapter"
        );

        long foreignFeedback = id(request(
                post("/api/projects/"
                        + otherProject
                        + "/feedback"),
                feedbackBody(
                        foreignSection,
                        "Feedback from another project."
                ),
                201
        ));

        request(
                post(feedbackPath(foreignFeedback) + "/tasks"),
                linkedTaskBody("To Do"),
                404
        );

        String result = request(
                get(projectPath() + "/tasks"),
                null,
                200
        );

        assertEquals(0, size(result, "$"));
    }

    // ==========================================
    // ARCHIVED TASKS AND AUTOMATIC PROGRESS
    // ==========================================

    @Test
    void archivedUnfinishedTaskDoesNotBlockResolution()
            throws Exception {

        long feedback = createFeedback();

        createLinkedTask(feedback, "Done");

        long unfinished = createLinkedTask(
                feedback,
                "To Do"
        );

        feedbackStatus(feedback, "Resolved", 400);

        request(
                delete(taskPath(unfinished)),
                null,
                200
        );

        String result = getFeedback(feedback);

        assertEquals(
                1,
                number(result, "$.feedback.totalTaskCount")
        );

        assertEquals(
                0,
                number(result, "$.feedback.openTaskCount")
        );

        feedbackStatus(feedback, "Resolved", 200);

        request(
                get(taskPath(unfinished)),
                null,
                404
        );

        assertEquals(
                100,
                number(getComponent(), "$.progress")
        );
    }

    @Test
    void completeLifecycleSynchronizesSectionProgress()
            throws Exception {

        long original = createFeedback();

        assertEquals(
                0,
                number(getComponent(), "$.progress")
        );

        long first = createLinkedTask(original, "To Do");

        long latest = createVersion(original);

        long second = createLinkedTask(latest, "To Do");

        taskStatus(first, "Done", 200);

        assertEquals(
                50,
                number(getComponent(), "$.progress")
        );

        taskStatus(second, "Done", 200);

        assertEquals(
                100,
                number(getComponent(), "$.progress")
        );

        feedbackStatus(latest, "Resolved", 200);

        taskStatus(first, "In Progress", 200);

        assertEquals(
                50,
                number(getComponent(), "$.progress")
        );

        assertEquals(
                "Open",
                text(getFeedback(latest), "$.feedback.status")
        );

        assertEquals(
                "Superseded",
                text(getFeedback(original), "$.feedback.status")
        );

        taskStatus(first, "Done", 200);

        feedbackStatus(latest, "Resolved", 200);

        assertEquals(
                100,
                number(getComponent(), "$.progress")
        );

        assertEquals(
                "Resolved",
                text(getFeedback(latest), "$.feedback.status")
        );
    }


    private String nextTaskTitle() {
        taskSequence++;

        return taskSequence == 1
                ? "Revise related literature"
                : "Revise related literature " + taskSequence;
    }
}


