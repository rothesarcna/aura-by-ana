
package com.csit321g1.ana.aura.service;

import com.csit321g1.ana.aura.dto.TaskDtos.TaskRequest;
import com.csit321g1.ana.aura.dto.TaskDtos.TaskResponse;
import com.csit321g1.ana.aura.dto.TaskDtos.TaskStatusRequest;

import com.csit321g1.ana.aura.exception.BadRequestException;
import com.csit321g1.ana.aura.exception.NotFoundException;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;

import com.csit321g1.ana.aura.model.Feedback;
import com.csit321g1.ana.aura.model.FeedbackStatus;
import com.csit321g1.ana.aura.model.HistoryType;
import com.csit321g1.ana.aura.model.ProjectComponent;
import com.csit321g1.ana.aura.model.ProjectMember;
import com.csit321g1.ana.aura.model.RevisionTask;
import com.csit321g1.ana.aura.model.TaskPriority;
import com.csit321g1.ana.aura.model.TaskStatus;
import com.csit321g1.ana.aura.model.WorkStatus;

import com.csit321g1.ana.aura.repository.FeedbackRepository;
import com.csit321g1.ana.aura.repository.RevisionTaskRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.stream.Collectors;

@Service
@Transactional
public class TaskService {

    private final RevisionTaskRepository tasks;
    private final FeedbackRepository feedbackRepo;
    private final AccessService access;
    private final SnapshotService snapshots;
    private final HistoryService history;
    private final NotificationService notifications;

    @PersistenceContext
    private EntityManager entityManager;

    public TaskService(
            RevisionTaskRepository tasks,
            FeedbackRepository feedbackRepo,
            AccessService access,
            SnapshotService snapshots,
            HistoryService history,
            NotificationService notifications
    ) {
        this.tasks = tasks;
        this.feedbackRepo = feedbackRepo;
        this.access = access;
        this.snapshots = snapshots;
        this.history = history;
        this.notifications = notifications;
    }

    // ==========================================
    // DEFAULT TASK PRIORITY
    // ==========================================

    private static TaskPriority priorityOrDefault(
            RevisionTask task
    ) {
        return task.getPriority() == null
                ? TaskPriority.MEDIUM
                : task.getPriority();
    }

    // ==========================================
    // TASK TITLE VALIDATION
    // ==========================================

    private static String normalizeTaskTitle(
            String title
    ) {
        if (title == null) {
            return "";
        }

        return title
                .replaceAll("(?U)\\s+", " ")
                .trim()
                .toLowerCase(Locale.ROOT);
    }

    private static String validateTaskTitle(
            String title
    ) {
        String cleaned = Text.clean(title);

        if (normalizeTaskTitle(cleaned).isEmpty()) {
            throw new BadRequestException(
                    "Task title is required."
            );
        }

        if (cleaned.length() > 200) {
            throw new BadRequestException(
                    "Task titles cannot exceed "
                    + "200 characters."
            );
        }

        return cleaned;
    }

    // ==========================================
    // SECTION LOCKING AND DUPLICATE PREVENTION
    // ==========================================

    private ProjectComponent lockTaskSection(
            Long projectId,
            Long componentId
    ) {
        ProjectComponent component =
                tasks.lockActiveComponent(
                        projectId,
                        componentId
                ).orElseThrow(
                        () -> new BadRequestException(
                                "This task belongs to an archived "
                                + "or unavailable project section."
                        )
                );

        // A locking query can return an entity
        // already present in the persistence context.
        // Refresh its state while holding the lock.
        entityManager.refresh(
                component,
                LockModeType.PESSIMISTIC_WRITE
        );

        validateActiveComponent(component);

        return component;
    }

    private RevisionTask lockTaskForMutation(
            Long projectId,
            Long taskId
    ) {
        RevisionTask task =
                access.task(projectId, taskId);

        // Always acquire the section lock first.
        // Creation, editing, status changes and
        // archiving must follow the same lock order.
        ProjectComponent component =
                lockTaskSection(
                        projectId,
                        task.getComponent_id().getId()
                );

        // Reload the latest committed task state
        // before evaluating permissions or changes.
        entityManager.refresh(
                task,
                LockModeType.PESSIMISTIC_WRITE
        );

        if (task.isArchived()
                || task.getProject() == null
                || !Objects.equals(
                        task.getProject().getId(),
                        projectId
                )) {

            throw new NotFoundException(
                    "Task not found in this project."
            );
        }

        if (task.getComponent_id() == null
                || !Objects.equals(
                        task.getComponent_id().getId(),
                        component.getId()
                )) {

            throw new BadRequestException(
                    "The task's section has changed. "
                    + "Refresh the workspace and try again."
            );
        }

        validateActiveComponent(component);

        return task;
    }

    private void validateUniqueTaskTitle(
            Long projectId,
            Long componentId,
            String title,
            Long excludedTaskId
    ) {
        String normalizedTitle =
                normalizeTaskTitle(title);

        List<RevisionTask> existingTasks =
                tasks.findActiveSectionTasksForUpdate(
                        projectId,
                        componentId
                );

        boolean duplicate = existingTasks
                .stream()
                .filter(task -> !task.isArchived())
                .filter(task ->
                        excludedTaskId == null
                        || !Objects.equals(
                                task.getId(),
                                excludedTaskId
                        )
                )
                .anyMatch(task ->
                        normalizedTitle.equals(
                                normalizeTaskTitle(
                                        task.getTitle()
                                )
                        )
                );

        if (duplicate) {
            throw new BadRequestException(
                    "A task named \""
                    + title
                    + "\" already exists in this section. "
                    + "Use the existing task or enter "
                    + "a different title."
            );
        }
    }

    // ==========================================
    // PROGRESS AND WORKFLOW VALIDATION
    // ==========================================

    private void validateActiveComponent(
            ProjectComponent component
    ) {
        if (component == null || component.isArchived()) {
            throw new BadRequestException(
                    "This task belongs to an archived "
                    + "or unavailable project section."
            );
        }
    }

    private void validateTaskCreation(
            ProjectComponent component
    ) {
        validateActiveComponent(component);

        if (component.getStatus() == WorkStatus.APPROVED) {
            throw new BadRequestException(
                    "This section has already been approved. "
                    + "Reopen the section for revision "
                    + "before adding new tasks."
            );
        }
    }

    private void validateTaskStatusChange(
            RevisionTask task,
            TaskStatus requestedStatus
    ) {
        ProjectComponent component =
                task.getComponent_id();

        validateActiveComponent(component);

        if (component.getStatus() == WorkStatus.APPROVED
                && requestedStatus != TaskStatus.DONE) {

            throw new BadRequestException(
                    "An approved section cannot contain "
                    + "unfinished tasks. Reopen the section "
                    + "for revision first."
            );
        }
    }

    private void validateTaskArchive(
            RevisionTask task
    ) {
        ProjectComponent component =
                task.getComponent_id();

        validateActiveComponent(component);

        if (component.getStatus() == WorkStatus.APPROVED) {
            throw new BadRequestException(
                    "Tasks belonging to an approved section "
                    + "cannot be archived. Reopen the section "
                    + "for revision first."
            );
        }
    }

    // ==========================================
    // CREATE TASK
    // ==========================================

    public TaskResponse create(
            Long userId,
            Long projectId,
            TaskRequest req,
            Long forcedFeedbackId
    ) {
        AccessService.ProjectAccess ctx =
                access.requireStudent(projectId, userId);

        // Prevent conflicting feedback references.
        if (forcedFeedbackId != null
                && req.feedbackId() != null
                && !Objects.equals(
                        forcedFeedbackId,
                        req.feedbackId()
                )) {

            throw new BadRequestException(
                    "The feedback in the request "
                    + "does not match the selected feedback."
            );
        }

        Long feedbackId =
                forcedFeedbackId != null
                        ? forcedFeedbackId
                        : req.feedbackId();

        Feedback feedback =
                feedbackId == null
                        ? null
                        : access.feedback(
                                projectId,
                                feedbackId
                        );

        // Only current, open feedback accepts new tasks.
        if (feedback != null) {

            FeedbackLifecycle.requireOpen(feedback);

            Feedback latest =
                    FeedbackLifecycle.latestVersion(
                            feedback,
                            id -> feedbackRepo
                                    .findFirstByPreviousFeedbackId(id)
                                    .orElse(null)
                    );

            if (!Objects.equals(
                    feedback.getId(),
                    latest.getId()
            )) {

                throw new BadRequestException(
                        "Link new tasks to the latest "
                        + "open feedback version."
                );
            }
        }

        ProjectComponent component;

        // Feedback-linked task.
        if (feedback != null) {

            component = feedback.getComponent_id();

            if (req.componentId() != null
                    && !req.componentId()
                            .equals(component.getId())) {

                throw new BadRequestException(
                        "The component does not match "
                        + "the feedback's component."
                );
            }

        } else {

            // General section task.
            if (req.componentId() == null) {

                throw new BadRequestException(
                        "Give a feedbackId, or a "
                        + "componentId for a general task."
                );
            }

            component = access.component(
                    projectId,
                    req.componentId()
            );
        }

        validateTaskCreation(component);

        String title =
                validateTaskTitle(req.title());

        // Preserve existing assignment permissions.
        ProjectMember assignee =
                access.requireTaskAssignment(
                        ctx,
                        req.assigneeId()
                );

        // Serialize task creation and title changes
        // within the same project section.
        component = lockTaskSection(
                projectId,
                component.getId()
        );

        validateTaskCreation(component);

        // Applies to both manual and AI-created tasks.
        validateUniqueTaskTitle(
                projectId,
                component.getId(),
                title,
                null
        );

        TaskStatus status =
                req.status() == null
                        ? TaskStatus.TO_DO
                        : req.status();

        RevisionTask task = new RevisionTask();

        task.setProject(ctx.project());
        task.setComponent_id(component);
        task.setFeedback_id(feedback);

        task.setTitle(title);

        task.setDescription(
                Text.clean(req.description())
        );

        task.setAssignee_id(assignee);
        task.setDueDate(req.dueDate());
        task.setStatus(status);

        task.setPriority(
                req.priority() == null
                        ? TaskPriority.MEDIUM
                        : req.priority()
        );

        task.setCompletedAt(
                status == TaskStatus.DONE
                        ? Instant.now()
                        : null
        );

        task.setCreated_by_id(ctx.user());

        task = tasks.save(task);

        history.entry(
                ctx.project(),
                ctx.user(),
                HistoryType.TASK,
                "Created task \""
                        + task.getTitle()
                        + "\" on \""
                        + component.getName()
                        + "\""
                        + (
                            assignee == null
                                    ? ""
                                    : ", assigned to "
                                        + assignee.getName()
                        )
                        + (
                            task.getDueDate() == null
                                    ? ""
                                    : ", due "
                                        + task.getDueDate()
                        )
        )
        .component(component)
        .feedback(feedback)
        .task(task)
        .save();

        notifyAssignee(ctx, task, assignee);

        // Progress is calculated from the current
        // section tasks by ProjectSnapshot.
        return snapshots.load(ctx.project())
                .toTask(task);
    }

    // ==========================================
    // LIST AND FILTER TASKS
    // ==========================================

    @Transactional(readOnly = true)
    public List<TaskResponse> list(
            Long userId,
            Long projectId,
            String status,
            Long assigneeId,
            boolean mine,
            Long componentId,
            Long feedbackId,
            LocalDate dueFrom,
            LocalDate dueTo,
            boolean overdue,
            String q
    ) {
        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

        TaskStatus wanted =
                Filters.parseEnum(
                        TaskStatus.class,
                        "status",
                        status
                );

        Filters.checkRange(dueFrom, dueTo);

        Long wantedAssignee =
                mine
                        ? ctx.member().getId()
                        : assigneeId;

        ProjectSnapshot snap =
                snapshots.load(ctx.project());

        return snap.tasks()
                .stream()
                .filter(task ->
                        wanted == null
                        || task.getStatus() == wanted
                )
                .filter(task ->
                        wantedAssignee == null
                        || (
                            task.getAssignee_id() != null
                            && wantedAssignee.equals(
                                task.getAssignee_id().getId()
                            )
                        )
                )
                .filter(task ->
                        componentId == null
                        || (
                            task.getComponent_id() != null
                            && componentId.equals(
                                task.getComponent_id().getId()
                            )
                        )
                )
                .filter(task ->
                        feedbackId == null
                        || (
                            task.getFeedback_id() != null
                            && feedbackId.equals(
                                task.getFeedback_id().getId()
                            )
                        )
                )
                .filter(task ->
                        Filters.inRange(
                                task.getDueDate(),
                                dueFrom,
                                dueTo
                        )
                )
                .filter(task ->
                        !overdue
                        || snap.isTaskOverdue(task)
                )
                .filter(task ->
                        Filters.matches(
                                q,
                                task.getTitle(),
                                task.getDescription()
                        )
                )
                .sorted(
                        Comparator
                            .comparingInt(snap::urgency)
                            .reversed()
                            .thenComparing(
                                RevisionTask::getDueDate,
                                Comparator.nullsLast(
                                    Comparator.naturalOrder()
                                )
                            )
                            .thenComparing(
                                RevisionTask::getId
                            )
                )
                .map(snap::toTask)
                .collect(Collectors.toList());
    }

    // ==========================================
    // LIST TASKS LINKED TO FEEDBACK
    // ==========================================

    @Transactional(readOnly = true)
    public List<TaskResponse> listForFeedback(
            Long userId,
            Long projectId,
            Long feedbackId
    ) {
        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

        Feedback feedback =
                access.feedback(
                        projectId,
                        feedbackId
                );

        ProjectSnapshot snap =
                snapshots.load(ctx.project());

        return snap.tasksOf(feedback.getId())
                .stream()
                .map(snap::toTask)
                .collect(Collectors.toList());
    }

    // ==========================================
    // GET TASK DETAILS
    // ==========================================

    @Transactional(readOnly = true)
    public TaskResponse get(
            Long userId,
            Long projectId,
            Long taskId
    ) {
        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

        RevisionTask task =
                access.task(
                        projectId,
                        taskId
                );

        return snapshots.load(ctx.project())
                .toTask(task);
    }

    // ==========================================
    // UPDATE TASK METADATA
    // ==========================================

    public TaskResponse update(
            Long userId,
            Long projectId,
            Long taskId,
            TaskRequest req
    ) {
        AccessService.ProjectAccess ctx =
                access.requireStudent(projectId, userId);

        RevisionTask task =
                lockTaskForMutation(
                        projectId,
                        taskId
                );

        // Owner can update any task.
        // Members can update their assigned tasks.
        access.requireTaskUpdate(ctx, task);

        validateActiveComponent(
                task.getComponent_id()
        );

        // Preserve the section relationship.
        if (req.componentId() != null
                && !Objects.equals(
                        req.componentId(),
                        task.getComponent_id().getId()
                )) {

            throw new BadRequestException(
                    "A task's component cannot "
                    + "be changed through this operation."
            );
        }

        // Preserve the original feedback relationship.
        Long currentFeedbackId =
                task.getFeedback_id() == null
                        ? null
                        : task.getFeedback_id().getId();

        if (req.feedbackId() != null
                && !Objects.equals(
                        req.feedbackId(),
                        currentFeedbackId
                )) {

            throw new BadRequestException(
                    "A task's feedback relationship "
                    + "cannot be changed through this operation."
            );
        }

        String newTitle =
                validateTaskTitle(req.title());

        ProjectMember currentAssignee =
                task.getAssignee_id();

        Long currentAssigneeId =
                currentAssignee == null
                        ? null
                        : currentAssignee.getId();

        ProjectMember newAssignee =
                currentAssignee;

        boolean reassigned =
                !Objects.equals(
                        currentAssigneeId,
                        req.assigneeId()
                );

        if (reassigned) {

            // Existing legacy assignments are
            // preserved unless explicitly changed.
            newAssignee =
                    access.requireTaskAssignment(
                            ctx,
                            req.assigneeId()
                    );
        }

        TaskPriority newPriority =
                req.priority() == null
                        ? priorityOrDefault(task)
                        : req.priority();

        ProjectComponent component =
                task.getComponent_id();

        validateActiveComponent(component);

        // Only check for new title conflicts when
        // the normalized title actually changes.
        // This preserves metadata editing for
        // existing legacy tasks.
        boolean titleChanged =
                !normalizeTaskTitle(task.getTitle())
                        .equals(
                                normalizeTaskTitle(newTitle)
                        );

        if (titleChanged) {

            validateUniqueTaskTitle(
                    projectId,
                    component.getId(),
                    newTitle,
                    task.getId()
            );
        }

        List<String> changes =
                new ArrayList<>();

        Text.diff(
                changes,
                "title",
                task.getTitle(),
                newTitle
        );

        Text.diff(
                changes,
                "assignee",
                currentAssignee == null
                        ? null
                        : currentAssignee.getName(),
                newAssignee == null
                        ? null
                        : newAssignee.getName()
        );

        Text.diff(
                changes,
                "due date",
                task.getDueDate(),
                req.dueDate()
        );

        Text.diff(
                changes,
                "priority",
                priorityOrDefault(task).getLabel(),
                newPriority.getLabel()
        );

        Text.diffQuiet(
                changes,
                "description",
                task.getDescription(),
                Text.clean(req.description())
        );

        task.setTitle(newTitle);

        task.setDescription(
                Text.clean(req.description())
        );

        task.setAssignee_id(newAssignee);
        task.setDueDate(req.dueDate());
        task.setPriority(newPriority);

        // Metadata updates must never modify
        // task status or completion timestamps.
        //
        // Reassignment changes member workload,
        // not the section completion percentage.

        tasks.save(task);

        if (!changes.isEmpty()) {

            history.entry(
                    ctx.project(),
                    ctx.user(),
                    HistoryType.TASK,
                    "Updated task \""
                            + task.getTitle()
                            + "\" ("
                            + String.join("; ", changes)
                            + ")"
            )
            .component(task.getComponent_id())
            .feedback(task.getFeedback_id())
            .task(task)
            .save();
        }

        if (reassigned) {
            notifyAssignee(
                    ctx,
                    task,
                    newAssignee
            );
        }

        return snapshots.load(ctx.project())
                .toTask(task);
    }

    // ==========================================
    // UPDATE TASK STATUS
    // ==========================================

    public TaskResponse setStatus(
            Long userId,
            Long projectId,
            Long taskId,
            TaskStatusRequest req
    ) {
        AccessService.ProjectAccess ctx =
                access.requireStudent(projectId, userId);

        RevisionTask task =
                lockTaskForMutation(
                        projectId,
                        taskId
                );

        access.requireTaskUpdate(ctx, task);

        validateActiveComponent(
                task.getComponent_id()
        );

        TaskStatus before = task.getStatus();
        TaskStatus after = req.status();

        if (after == null) {

            throw new BadRequestException(
                    "Task status is required."
            );
        }

        if (before != after) {

            // Prevent reopening tasks under
            // an already approved section.
            validateTaskStatusChange(task, after);

            task.setStatus(after);

            // Completing a task records its timestamp.
            // Reopening clears the current completion
            // timestamp while preserving history.
            task.setCompletedAt(
                    after == TaskStatus.DONE
                            ? Instant.now()
                            : null
            );

            tasks.save(task);

            history.entry(
                    ctx.project(),
                    ctx.user(),
                    HistoryType.STATUS_CHANGE,
                    "Task \""
                            + task.getTitle()
                            + "\" changed from "
                            + before.getLabel()
                            + " to "
                            + after.getLabel()
            )
            .component(task.getComponent_id())
            .feedback(task.getFeedback_id())
            .task(task)
            .values(
                    before.getLabel(),
                    after.getLabel()
            )
            .save();
        }

        // Any unfinished linked task must not leave
        // the latest feedback incorrectly resolved.
        if (after != TaskStatus.DONE) {

            reopenLinkedFeedback(ctx, task);
        }

        // Section progress, project progress,
        // and member statistics are recalculated
        // dynamically by ProjectSnapshot.

        return snapshots.load(ctx.project())
                .toTask(task);
    }

    // ==========================================
    // ARCHIVE TASK
    // ==========================================

    public void delete(
            Long userId,
            Long projectId,
            Long taskId
    ) {
        AccessService.ProjectAccess ctx =
                access.requireStudent(projectId, userId);

        RevisionTask task =
                lockTaskForMutation(
                        projectId,
                        taskId
                );

        // Preserve owner-only archive permission.
        access.requireTaskDelete(ctx, task);

        validateTaskArchive(task);

        // Soft archive preserves task identity,
        // feedback relationships and history.
        task.setArchived(true);

        tasks.save(task);

        history.entry(
                ctx.project(),
                ctx.user(),
                HistoryType.TASK,
                "Removed (archived) task \""
                        + task.getTitle()
                        + "\""
        )
        .component(task.getComponent_id())
        .feedback(task.getFeedback_id())
        .task(task)
        .save();

        // Archived tasks are automatically excluded
        // from subsequent progress calculations.
    }

    // ==========================================
    // FEEDBACK LIFECYCLE SYNCHRONIZATION
    // ==========================================

    private void reopenLinkedFeedback(
            AccessService.ProjectAccess ctx,
            RevisionTask task
    ) {

        Feedback linked = task.getFeedback_id();

        // General tasks do not affect feedback status.
        if (linked == null) {
            return;
        }

        FeedbackLifecycle.requireActiveSection(linked);

        if (linked.getProject() == null
                || !Objects.equals(
                        linked.getProject().getId(),
                        ctx.project().getId()
                )
                || !Objects.equals(
                        linked.getComponent_id().getId(),
                        task.getComponent_id().getId()
                )) {

            throw new BadRequestException(
                    "The task has an invalid "
                    + "feedback relationship."
            );
        }

        // Historical tasks remain linked to their
        // original feedback. Only the latest version
        // is eligible for reopening.

        Feedback latest =
                FeedbackLifecycle.latestVersion(
                        linked,
                        id -> feedbackRepo
                                .findFirstByPreviousFeedbackId(id)
                                .orElse(null)
                );

        if (latest == null) {
            return;
        }

        FeedbackLifecycle.requireEditable(latest);

        if (latest.getStatus()
                != FeedbackStatus.RESOLVED) {

            return;
        }

        latest.setStatus(FeedbackStatus.OPEN);
        latest.setResolvedAt(null);

        feedbackRepo.save(latest);

        history.entry(
                ctx.project(),
                ctx.user(),
                HistoryType.STATUS_CHANGE,
                "Reopened feedback because linked task \""
                        + task.getTitle()
                        + "\" requires further work."
        )
        .component(task.getComponent_id())
        .feedback(latest)
        .task(task)
        .values(
                FeedbackStatus.RESOLVED.getLabel(),
                FeedbackStatus.OPEN.getLabel()
        )
        .save();
    }

    // ==========================================
    // ASSIGNMENT NOTIFICATIONS
    // ==========================================

    private void notifyAssignee(
            AccessService.ProjectAccess ctx,
            RevisionTask task,
            ProjectMember assignee
    ) {
        if (assignee == null
                || assignee.getUser() == null
                || Objects.equals(
                        assignee.getUser().getId(),
                        ctx.user().getId()
                )) {

            return;
        }

        notifications.notifyUser(
                assignee.getUser(),
                ctx.project(),
                "TASK_ASSIGNED",
                "You were assigned: "
                        + task.getTitle()
                        + (
                            task.getDueDate() == null
                                    ? ""
                                    : " (due "
                                        + task.getDueDate()
                                        + ")"
                        )
        );
    }
}
