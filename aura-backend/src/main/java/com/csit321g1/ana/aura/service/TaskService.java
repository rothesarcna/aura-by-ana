
package com.csit321g1.ana.aura.service;

import com.csit321g1.ana.aura.dto.TaskDtos.TaskRequest;
import com.csit321g1.ana.aura.dto.TaskDtos.TaskResponse;
import com.csit321g1.ana.aura.dto.TaskDtos.TaskStatusRequest;

import com.csit321g1.ana.aura.exception.BadRequestException;

import com.csit321g1.ana.aura.model.Feedback;
import com.csit321g1.ana.aura.model.FeedbackStatus;
import com.csit321g1.ana.aura.model.HistoryType;
import com.csit321g1.ana.aura.model.ProjectComponent;
import com.csit321g1.ana.aura.model.ProjectMember;
import com.csit321g1.ana.aura.model.RevisionTask;
import com.csit321g1.ana.aura.model.TaskPriority;
import com.csit321g1.ana.aura.model.TaskStatus;

import com.csit321g1.ana.aura.repository.RevisionTaskRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.stream.Collectors;

@Service
@Transactional
public class TaskService {

    private final RevisionTaskRepository tasks;
    private final AccessService access;
    private final SnapshotService snapshots;
    private final HistoryService history;
    private final NotificationService notifications;

    public TaskService(
            RevisionTaskRepository tasks,
            AccessService access,
            SnapshotService snapshots,
            HistoryService history,
            NotificationService notifications
    ) {

        this.tasks = tasks;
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
    // CREATE TASK
    // ==========================================

    public TaskResponse create(
            Long userId,
            Long projectId,
            TaskRequest req,
            Long forcedFeedbackId
    ) {

        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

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

        // Tasks must reference the latest
        // active feedback version.
        if (feedback != null
                && feedback.getStatus()
                    == FeedbackStatus.SUPERSEDED) {

            throw new BadRequestException(
                    "That feedback was replaced "
                    + "by a newer version. "
                    + "Link the task to the latest version."
            );
        }

        ProjectComponent component;

        // ======================================
        // FEEDBACK-LINKED TASK
        // ======================================

        if (feedback != null) {

            component =
                    feedback.getComponent_id();

            if (req.componentId() != null
                    && !req.componentId()
                        .equals(component.getId())) {

                throw new BadRequestException(
                        "The component does not match "
                        + "the feedback's component."
                );
            }

        } else {

            // ==================================
            // GENERAL COMPONENT TASK
            // ==================================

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

        // ======================================
        // ENFORCE OPTION A ASSIGNMENT RULES
        // ======================================

        ProjectMember assignee =
                access.requireTaskAssignment(
                        ctx,
                        req.assigneeId()
                );

        TaskStatus status =
                req.status() == null
                    ? TaskStatus.TO_DO
                    : req.status();

        RevisionTask task = new RevisionTask();

        task.setProject(ctx.project());
        task.setComponent_id(component);
        task.setFeedback_id(feedback);

        task.setTitle(
                Text.clean(req.title())
        );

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

        // ======================================
        // RECORD TASK CREATION HISTORY
        // ======================================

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

        notifyAssignee(
                ctx,
                task,
                assignee
        );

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

        Filters.checkRange(
                dueFrom,
                dueTo
        );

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
                    Comparator.comparing(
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
    // UPDATE TASK
    // ==========================================

    public TaskResponse update(
            Long userId,
            Long projectId,
            Long taskId,
            TaskRequest req
    ) {

        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

        RevisionTask task =
                access.task(
                        projectId,
                        taskId
                );

        // Owner can update any task.
        // Members can update their own tasks.
        access.requireTaskUpdate(ctx, task);

        // Preserve component relationships.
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

        // Preserve feedback relationships.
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

            // Validate new assignments only.
            // Existing legacy relationships are
            // preserved until explicitly changed.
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

        List<String> changes =
                new ArrayList<>();

        Text.diff(
                changes,
                "title",
                task.getTitle(),
                Text.clean(req.title())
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

        task.setTitle(
                Text.clean(req.title())
        );

        task.setDescription(
                Text.clean(req.description())
        );

        task.setAssignee_id(newAssignee);
        task.setDueDate(req.dueDate());
        task.setPriority(newPriority);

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
                access.require(projectId, userId);

        RevisionTask task =
                access.task(
                        projectId,
                        taskId
                );

        // Prevent members from changing
        // another member's task status.
        access.requireTaskUpdate(ctx, task);

        TaskStatus before = task.getStatus();
        TaskStatus after = req.status();

        if (before != after) {

            task.setStatus(after);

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
                access.require(projectId, userId);

        RevisionTask task =
                access.task(
                        projectId,
                        taskId
                );

        // Only the project owner can delete tasks.
        access.requireTaskDelete(ctx, task);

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
