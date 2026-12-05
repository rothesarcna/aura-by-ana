
package com.csit321g1.ana.aura.service;

import com.csit321g1.ana.aura.dto.ComponentDtos.ComponentResponse;
import com.csit321g1.ana.aura.dto.FeedbackDtos.FeedbackResponse;
import com.csit321g1.ana.aura.dto.FeedbackDtos.ReplyResponse;
import com.csit321g1.ana.aura.dto.ProjectDtos.MemberResponse;
import com.csit321g1.ana.aura.dto.ProjectDtos.ProjectResponse;
import com.csit321g1.ana.aura.dto.TaskDtos.TaskResponse;

import com.csit321g1.ana.aura.model.Feedback;
import com.csit321g1.ana.aura.model.FeedbackReply;
import com.csit321g1.ana.aura.model.FeedbackStatus;
import com.csit321g1.ana.aura.model.FeedbackType;
import com.csit321g1.ana.aura.model.Project;
import com.csit321g1.ana.aura.model.ProjectComponent;
import com.csit321g1.ana.aura.model.ProjectMember;
import com.csit321g1.ana.aura.model.RevisionTask;
import com.csit321g1.ana.aura.model.TaskPriority;
import com.csit321g1.ana.aura.model.TaskStatus;
import com.csit321g1.ana.aura.model.WorkStatus;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

public class ProjectSnapshot {

    private final Project project;
    private final LocalDate today;

    private final List<ProjectMember> members;
    private final List<ProjectComponent> components;
    private final List<Feedback> feedback;
    private final List<RevisionTask> tasks;

    private final Map<Long, ProjectMember> memberById =
            new HashMap<>();

    private final Map<Long, ProjectComponent> componentById =
            new HashMap<>();

    private final Map<Long, Feedback> supersededBy =
            new HashMap<>();

    private final Map<Long, List<RevisionTask>>
            tasksByFeedback;

    private final Map<Long, List<RevisionTask>>
            tasksByMember;

    private final Map<Long, List<RevisionTask>>
            tasksByComponent;

    private final Map<Long, List<ProjectComponent>>
            componentsByOwner;

    private final Map<Long, List<ReplyResponse>>
            repliesByFeedback;

    // ==========================================
    // BUILD PROJECT SNAPSHOT
    // ==========================================

    ProjectSnapshot(
            Project project,
            LocalDate today,
            List<ProjectMember> allMembers,
            List<ProjectComponent> allComponents,
            List<Feedback> allFeedback,
            List<FeedbackReply> allReplies,
            List<RevisionTask> unarchivedTasks
    ) {

        this.project = project;
        this.today = today;
        this.members = allMembers;

        allMembers.forEach(member ->
                memberById.put(
                        member.getId(),
                        member
                )
        );

        allComponents.forEach(component ->
                componentById.put(
                        component.getId(),
                        component
                )
        );

        // Working views exclude archived sections.
        this.components = allComponents.stream()
                .filter(c -> !c.isArchived())
                .collect(Collectors.toList());

        this.feedback = allFeedback.stream()
                .filter(f ->
                        f.getComponent_id() != null
                        && !f.getComponent_id().isArchived()
                )
                .collect(Collectors.toList());

        // Preserve feedback version relationships.
        for (Feedback f : allFeedback) {

            if (f.getPreviousFeedback() != null) {

                supersededBy.put(
                        f.getPreviousFeedback().getId(),
                        f
                );
            }
        }

        // Only active tasks belonging to active
        // project sections contribute to progress.
        this.tasks = unarchivedTasks.stream()
                .filter(t ->
                        !t.isArchived()
                        && t.getComponent_id() != null
                        && !t.getComponent_id().isArchived()
                        && t.getProject() != null
                        && Objects.equals(
                                t.getProject().getId(),
                                project.getId()
                        )
                        && componentById.containsKey(
                                t.getComponent_id().getId()
                        )
                )
                .collect(Collectors.toList());

        // Index feedback-linked tasks.
        this.tasksByFeedback = this.tasks.stream()
                .filter(t -> t.getFeedback_id() != null)
                .collect(
                        Collectors.groupingBy(
                                t -> t.getFeedback_id().getId()
                        )
                );

        // Index member assignments.
        this.tasksByMember = this.tasks.stream()
                .filter(t -> t.getAssignee_id() != null)
                .collect(
                        Collectors.groupingBy(
                                t -> t.getAssignee_id().getId()
                        )
                );

        // Index all section-linked tasks.
        // Includes both general and feedback-linked tasks.
        this.tasksByComponent = this.tasks.stream()
                .collect(
                        Collectors.groupingBy(
                                t -> t.getComponent_id().getId()
                        )
                );

        // Index component ownership.
        this.componentsByOwner = this.components.stream()
                .filter(c -> c.getOwner_id() != null)
                .collect(
                        Collectors.groupingBy(
                                c -> c.getOwner_id().getId()
                        )
                );

        // Index feedback replies.
        this.repliesByFeedback = allReplies.stream()
                .collect(
                        Collectors.groupingBy(
                                r -> r.getFeedback().getId(),
                                Collectors.mapping(
                                        r -> new ReplyResponse(
                                                r.getId(),
                                                r.getAuthorName(),
                                                r.getText(),
                                                r.getCreatedAt()
                                        ),
                                        Collectors.toList()
                                )
                        )
                );
    }

    // ==========================================
    // SNAPSHOT ACCESSORS
    // ==========================================

    public Project project() {
        return project;
    }

    public LocalDate today() {
        return today;
    }

    public List<ProjectMember> activeMembers() {

        return members.stream()
                .filter(ProjectMember::isActive)
                .collect(Collectors.toList());
    }

    public List<ProjectComponent> components() {
        return components;
    }

    public List<Feedback> feedback() {
        return feedback;
    }

    public List<RevisionTask> tasks() {
        return tasks;
    }

    public List<RevisionTask> tasksOf(
            Long feedbackId
    ) {

        return tasksByFeedback.getOrDefault(
                feedbackId,
                List.of()
        );
    }

    public List<RevisionTask> tasksOfMember(
            Long memberId
    ) {

        return tasksByMember.getOrDefault(
                memberId,
                List.of()
        );
    }

    public List<RevisionTask> tasksOfComponent(
            Long componentId
    ) {

        return tasksByComponent.getOrDefault(
                componentId,
                List.of()
        );
    }

    public List<ProjectComponent> componentsOfMember(
            Long memberId
    ) {

        return componentsByOwner.getOrDefault(
                memberId,
                List.of()
        );
    }

    // ==========================================
    // CENTRALIZED PROGRESS CALCULATIONS
    // ==========================================

    public static int completionPercentage(
            long completed,
            long total
    ) {

        if (total <= 0) {
            return 0;
        }

        long safeCompleted = Math.max(
                0,
                Math.min(completed, total)
        );

        return (int) Math.round(
                safeCompleted * 100.0 / total
        );
    }

    public int componentTaskCount(
            Long componentId
    ) {

        return tasksOfComponent(componentId).size();
    }

    public int componentCompletedTaskCount(
            Long componentId
    ) {

        return (int) tasksOfComponent(componentId)
                .stream()
                .filter(t ->
                        t.getStatus() == TaskStatus.DONE
                )
                .count();
    }

    public int componentOpenTaskCount(
            Long componentId
    ) {

        return componentTaskCount(componentId)
                - componentCompletedTaskCount(componentId);
    }

    public boolean hasUnfinishedTasks(
            Long componentId
    ) {

        return componentOpenTaskCount(componentId) > 0;
    }

    public boolean hasApprovalConflict(
            ProjectComponent component
    ) {

        return component != null
                && !component.isArchived()
                && component.getStatus() == WorkStatus.APPROVED
                && hasUnfinishedTasks(component.getId());
    }

    public int componentProgress(
            ProjectComponent component
    ) {

        if (component == null || component.isArchived()) {
            return 0;
        }

        int total = componentTaskCount(
                component.getId()
        );

        int completed = componentCompletedTaskCount(
                component.getId()
        );

        // An approved deliverable without tracked
        // tasks is considered completed.
        if (total == 0) {

            return component.getStatus() == WorkStatus.APPROVED
                    ? 100
                    : 0;
        }

        // When tasks exist, actual completion is
        // authoritative, even for approved sections.
        return completionPercentage(
                completed,
                total
        );
    }

    public int overallProgress() {

        if (components.isEmpty()) {
            return 0;
        }

        // Project completion requires approval, not merely completed tasks.
        long approved = components.stream()
                .filter(c -> c.getStatus() == WorkStatus.APPROVED)
                .filter(c -> !hasUnfinishedTasks(c.getId()))
                .count();
        return completionPercentage(approved, components.size());
    }

    public int overallTaskCompletionRate() {

        long completed = tasks.stream()
                .filter(t ->
                        t.getStatus() == TaskStatus.DONE
                )
                .count();

        return completionPercentage(
                completed,
                tasks.size()
        );
    }

    // ==========================================
    // DEADLINE AND PRIORITY CALCULATIONS
    // ==========================================

    public boolean isComponentOverdue(
            ProjectComponent c
    ) {

        return c.getDueDate() != null
                && c.getDueDate().isBefore(today)
                && c.getStatus() != WorkStatus.APPROVED;
    }

    public boolean isTaskOverdue(
            RevisionTask t
    ) {

        return t.getDueDate() != null
                && t.getDueDate().isBefore(today)
                && t.getStatus() != TaskStatus.DONE;
    }

    public TaskPriority priorityOf(
            RevisionTask t
    ) {

        return t.getPriority() == null
                ? TaskPriority.MEDIUM
                : t.getPriority();
    }

    public int urgency(RevisionTask t) {

        if (t.getStatus() == TaskStatus.DONE) {
            return -1;
        }

        int score = switch (priorityOf(t)) {
            case URGENT -> 40;
            case HIGH -> 30;
            case MEDIUM -> 20;
            case LOW -> 10;
        };

        if (t.getDueDate() != null) {

            long days = ChronoUnit.DAYS.between(
                    today,
                    t.getDueDate()
            );

            score += days < 0
                    ? 50
                    : days <= 2
                        ? 30
                        : days <= 7
                            ? 15
                            : 0;
        }

        return score;
    }

    // ==========================================
    // ENTITY DISPLAY NAMES
    // ==========================================

    public String componentName(
            Long componentId
    ) {

        ProjectComponent c =
                componentById.get(componentId);

        return c == null
                ? null
                : c.getName();
    }

    private String memberDisplayName(
            ProjectMember member
    ) {

        if (member == null) {
            return null;
        }

        if (member.isActive()
                && member.getUser() != null) {

            return member.getUser().getFullName();
        }

        // Preserve historical member identities.
        return member.getName();
    }

    private String memberDisplayEmail(
            ProjectMember member
    ) {

        if (member.isActive()
                && member.getUser() != null) {

            return member.getUser().getEmail();
        }

        return member.getEmail();
    }

    // ==========================================
    // MEMBER RESPONSE AND WORKLOAD
    // ==========================================

    public MemberResponse toMember(
            ProjectMember member
    ) {

        List<RevisionTask> assigned =
                tasksOfMember(member.getId());

        int total = assigned.size();

        int completed = (int) assigned.stream()
                .filter(t ->
                        t.getStatus() == TaskStatus.DONE
                )
                .count();

        int overdue = (int) assigned.stream()
                .filter(this::isTaskOverdue)
                .count();

        int ownedComponents =
                componentsOfMember(
                        member.getId()
                ).size();

        int completionRate = completionPercentage(
                completed,
                total
        );

        Long userId = member.getUser() == null
                ? null
                : member.getUser().getId();

        boolean owner =
                userId != null
                && project.getOwner() != null
                && Objects.equals(
                        userId,
                        project.getOwner().getId()
                );

        return new MemberResponse(
                member.getId(),
                memberDisplayName(member),
                memberDisplayEmail(member),
                member.getRole(),
                userId,
                member.getUser() != null,
                member.isActive(),
                member.getResponsibilities(),
                owner,
                total,
                completed,
                total - completed,
                overdue,
                ownedComponents,
                completionRate,
                member.getUser() == null
                        ? null
                        : member.getUser().getRole()
        );
    }

    // ==========================================
    // COMPONENT RESPONSE
    // ==========================================


    public ComponentResponse toComponent(
            ProjectComponent c
    ) {

        int openFeedback = (int) feedback.stream()
                .filter(f ->
                        Objects.equals(
                                f.getComponent_id().getId(),
                                c.getId()
                        )
                        && f.getStatus() == FeedbackStatus.OPEN
                )
                .count();

        int totalTasks = componentTaskCount(
                c.getId()
        );

        int completedTasks = componentCompletedTaskCount(
                c.getId()
        );

        int openTasks = totalTasks - completedTasks;

        return new ComponentResponse(
                c.getId(),
                project.getId(),
                c.getName(),
                c.getDescription(),
                c.getType(),
                c.getStatus(),
                c.getDueDate(),

                componentProgress(c),

                c.getOwner_id() == null
                        ? null
                        : c.getOwner_id().getId(),

                memberDisplayName(c.getOwner_id()),

                isComponentOverdue(c),

                openFeedback,

                openTasks,

                c.getCreatedAt(),

                c.getUpdatedAt(),

                totalTasks,

                completedTasks,

                hasApprovalConflict(c)
        );
    }


    // ==========================================
    // FEEDBACK RESPONSE
    // ==========================================

    public FeedbackResponse toFeedback(
            Feedback f
    ) {

        List<RevisionTask> linked =
                f.getStatus() == FeedbackStatus.SUPERSEDED

                        ? tasksOf(f.getId())

                        : FeedbackLifecycle.linkedTasks(
                                f,
                                FeedbackLifecycle.versionChain(
                                        f,
                                        supersededBy::get
                                ),
                                tasks
                        );

        int open = (int) linked.stream()
                .filter(t ->
                        t.getStatus() != TaskStatus.DONE
                )
                .count();

        Feedback newer =
                supersededBy.get(f.getId());

        var sourceSubmission =
                f.getSourceSubmission();

        return new FeedbackResponse(
                f.getId(),
                project.getId(),
                f.getComponent_id().getId(),
                f.getComponent_id().getName(),
                f.getType(),
                f.getText(),
                f.getGivenBy(),
                f.getReceivedOn(),
                f.getStatus(),
                f.getVersionNumber(),

                f.getPreviousFeedback() == null
                        ? null
                        : f.getPreviousFeedback().getId(),

                newer == null
                        ? null
                        : newer.getId(),

                open,
                linked.size(),

                f.getRecorded_by_id() == null
                        ? null
                        : f.getRecorded_by_id().getFullName(),

                f.getRecorded_by_id() == null
                        ? null
                        : f.getRecorded_by_id().getId(),

                f.getRecorded_by_id() == null
                        ? null
                        : f.getRecorded_by_id().getRole(),

                f.getCreatedAt(),
                f.getResolvedAt(),

                repliesByFeedback.getOrDefault(
                        f.getId(),
                        List.of()
                ),

                f.getClarifiesFeedback() == null
                        ? null
                        : f.getClarifiesFeedback().getId(),

                conflictsOf(f),

                sourceSubmission == null
                        ? null
                        : sourceSubmission.getId(),

                sourceSubmission == null
                        ? null
                        : sourceSubmission.getVersion_number(),

                sourceSubmission == null
                        ? null
                        : sourceSubmission.getReviewSource()
        );
    }

    // ==========================================
    // CONFLICTING FEEDBACK DETECTION
    // ==========================================

    private List<Long> conflictsOf(
            Feedback f
    ) {

        if (f.getStatus() != FeedbackStatus.OPEN
                || f.getType() != FeedbackType.FEEDBACK) {

            return List.of();
        }

        return feedback.stream()
                .filter(other ->
                        !other.getId().equals(f.getId())
                        && other.getStatus()
                            == FeedbackStatus.OPEN
                        && other.getType()
                            == FeedbackType.FEEDBACK
                        && other.getComponent_id().getId()
                            .equals(
                                    f.getComponent_id().getId()
                            )
                        && ConflictDetector.conflicts(
                                f.getText(),
                                other.getText()
                        )
                )
                .map(Feedback::getId)
                .collect(Collectors.toList());
    }

    // ==========================================
    // TASK RESPONSE
    // ==========================================

    public TaskResponse toTask(
            RevisionTask t
    ) {

        return new TaskResponse(
                t.getId(),
                project.getId(),
                t.getComponent_id().getId(),
                t.getComponent_id().getName(),

                t.getFeedback_id() == null
                        ? null
                        : t.getFeedback_id().getId(),

                t.getFeedback_id() == null
                        ? null
                        : Text.snippet(
                                t.getFeedback_id().getText(),
                                120
                        ),

                t.getTitle(),
                t.getDescription(),
                t.getStatus(),

                t.getAssignee_id() == null
                        ? null
                        : t.getAssignee_id().getId(),

                memberDisplayName(t.getAssignee_id()),

                t.getDueDate(),
                isTaskOverdue(t),
                t.getCompletedAt(),
                t.getCreatedAt(),
                t.getUpdatedAt(),
                priorityOf(t),
                urgency(t)
        );
    }

    // ==========================================
    // PROJECT RESPONSE
    // ==========================================

    public ProjectResponse toProject() {

        int openTasks = (int) tasks.stream()
                .filter(t ->
                        t.getStatus() != TaskStatus.DONE
                )
                .count();

        int unresolved = (int) feedback.stream()
                .filter(f ->
                        f.getStatus() == FeedbackStatus.OPEN
                )
                .count();

        return new ProjectResponse(
                project.getId(),
                project.getTitle(),
                project.getType(),
                project.getAdviser(),
                project.getAdviser(),
                project.getStartDate(),
                project.getDescription(),
                project.getSemester(),
                project.getSubjectSection(),
                project.getDeadline(),

                project.getStatus() == null
                        ? WorkStatus.PENDING
                        : project.getStatus(),

                overallProgress(),
                components.size(),
                openTasks,
                unresolved,

                project.getOwner() == null
                        ? null
                        : project.getOwner().getId(),

                activeMembers().stream()
                        .map(this::toMember)
                        .collect(Collectors.toList()),

                project.getCreatedAt(),
                project.getUpdatedAt()
        );
    }
}
