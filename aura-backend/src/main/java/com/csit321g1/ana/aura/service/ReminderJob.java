package com.csit321g1.ana.aura.service;

import com.csit321g1.ana.aura.model.Feedback;
import com.csit321g1.ana.aura.model.FeedbackStatus;
import com.csit321g1.ana.aura.model.FeedbackType;
import com.csit321g1.ana.aura.model.Project;
import com.csit321g1.ana.aura.model.ProjectComponent;
import com.csit321g1.ana.aura.model.ProjectMember;
import com.csit321g1.ana.aura.model.RevisionTask;
import com.csit321g1.ana.aura.model.TaskStatus;
import com.csit321g1.ana.aura.model.WorkStatus;

import com.csit321g1.ana.aura.repository.FeedbackRepository;
import com.csit321g1.ana.aura.repository.ProjectComponentRepository;
import com.csit321g1.ana.aura.repository.ProjectRepository;
import com.csit321g1.ana.aura.repository.RevisionTaskRepository;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;

import java.util.Objects;

@Component
public class ReminderJob {

    private static final ZoneId REMINDER_ZONE =
            ZoneId.of("Asia/Manila");

    private static final int TASK_REMINDER_DAYS = 2;

    private static final int SECTION_REMINDER_DAYS = 3;

    private static final int CLARIFICATION_REMINDER_DAYS = 3;

    private final ProjectRepository projects;

    private final RevisionTaskRepository tasks;

    private final ProjectComponentRepository components;

    private final FeedbackRepository feedback;

    private final NotificationService notifications;

    public ReminderJob(
            ProjectRepository projects,
            RevisionTaskRepository tasks,
            ProjectComponentRepository components,
            FeedbackRepository feedback,
            NotificationService notifications
    ) {

        this.projects = projects;
        this.tasks = tasks;
        this.components = components;
        this.feedback = feedback;
        this.notifications = notifications;
    }

    // ==========================================
    // DAILY REMINDER SCHEDULE
    // ==========================================

    @Scheduled(
            cron = "0 0 7 * * *",
            zone = "Asia/Manila"
    )
    @Transactional
    public void run() {

        LocalDate today =
                LocalDate.now(REMINDER_ZONE);

        Instant clarificationCutoff =
                Instant.now().minus(
                        CLARIFICATION_REMINDER_DAYS,
                        ChronoUnit.DAYS
                );

        for (Project project : projects.findAll()) {

            if (project.isArchived()) {
                continue;
            }

            remindTasks(project, today);

            remindSections(project, today);

            remindClarifications(
                    project,
                    clarificationCutoff
            );
        }
    }

    // ==========================================
    // TASK DEADLINE REMINDERS
    // ==========================================

    private void remindTasks(
            Project project,
            LocalDate today
    ) {

        for (RevisionTask task :
                tasks.findByProjectIdAndArchivedFalse(
                        project.getId()
                )) {

            ProjectComponent component =
                    task.getComponent_id();

            if (task.isArchived()
                    || task.getStatus() == TaskStatus.DONE
                    || task.getDueDate() == null
                    || component == null
                    || component.isArchived()
                    || component.getStatus()
                            == WorkStatus.APPROVED) {

                continue;
            }

            long days = ChronoUnit.DAYS.between(
                    today,
                    task.getDueDate()
            );

            if (days > TASK_REMINDER_DAYS) {
                continue;
            }

            String type =
                    days < 0
                            ? "TASK_OVERDUE"
                            : "TASK_DUE_SOON";

            String message =
                    "Task \"" + task.getTitle() + "\""
                    + " in " + component.getName()
                    + " " + deadlineMessage(
                            days,
                            task.getDueDate()
                    );

            ProjectMember assignee =
                    task.getAssignee_id();

            boolean validAssignee =
                    assignee != null
                    && assignee.isActive()
                    && assignee.getUser() != null
                    && assignee.getProject() != null
                    && Objects.equals(
                            assignee.getProject().getId(),
                            project.getId()
                    );

            if (validAssignee) {

                notifications.notifyUser(
                        assignee.getUser(),
                        project,
                        type,
                        message,
                        "TASK",
                        task.getId()
                );

            } else {

                // Unassigned tasks or tasks with
                // inactive assignees remain visible
                // to the active project team.

                notifications.notifyProject(
                        project,
                        null,
                        type,
                        message,
                        "TASK",
                        task.getId()
                );
            }
        }
    }

    // ==========================================
    // SECTION DEADLINE REMINDERS
    // ==========================================

    private void remindSections(
            Project project,
            LocalDate today
    ) {

        for (ProjectComponent component :
                components.findByProjectId(
                        project.getId()
                )) {

            if (component.isArchived()
                    || component.getStatus()
                            == WorkStatus.APPROVED
                    || component.getDueDate() == null) {

                continue;
            }

            long days = ChronoUnit.DAYS.between(
                    today,
                    component.getDueDate()
            );

            if (days > SECTION_REMINDER_DAYS) {
                continue;
            }

            String type =
                    days < 0
                            ? "SECTION_OVERDUE"
                            : "DEADLINE";

            String message =
                    "Section \"" + component.getName()
                    + "\" "
                    + deadlineMessage(
                            days,
                            component.getDueDate()
                    );

            notifications.notifyProject(
                    project,
                    null,
                    type,
                    message,
                    "SECTION",
                    component.getId()
            );
        }
    }

    // ==========================================
    // UNRESOLVED CLARIFICATION REMINDERS
    // ==========================================

    private void remindClarifications(
            Project project,
            Instant cutoff
    ) {

        for (Feedback item :
                feedback.findByProjectId(
                        project.getId()
                )) {

            ProjectComponent component =
                    item.getComponent_id();

            if (item.getType()
                            != FeedbackType.CLARIFICATION
                    || item.getStatus()
                            != FeedbackStatus.OPEN
                    || component == null
                    || component.isArchived()
                    || component.getStatus()
                            == WorkStatus.APPROVED
                    || item.getCreatedAt() == null
                    || item.getCreatedAt().isAfter(cutoff)) {

                continue;
            }

            boolean superseded =
                    feedback
                            .findFirstByPreviousFeedbackId(
                                    item.getId()
                            )
                            .isPresent();

            if (superseded) {
                continue;
            }

            String message =
                    "Clarification still unresolved in "
                    + component.getName()
                    + ": "
                    + Text.snippet(
                            item.getText(),
                            60
                    );

            notifications.notifyProject(
                    project,
                    null,
                    "CLARIFICATION_PENDING",
                    message,
                    "FEEDBACK",
                    item.getId()
            );
        }
    }

    // ==========================================
    // DEADLINE MESSAGE FORMATTER
    // ==========================================

    private String deadlineMessage(
            long days,
            LocalDate dueDate
    ) {

        if (days < 0) {

            long overdueDays = Math.abs(days);

            return "is overdue by "
                    + overdueDays
                    + (overdueDays == 1
                            ? " day"
                            : " days")
                    + " (due " + dueDate + ").";
        }

        if (days == 0) {

            return "is due today ("
                    + dueDate
                    + ").";
        }

        if (days == 1) {

            return "is due tomorrow ("
                    + dueDate
                    + ").";
        }

        return "is due in "
                + days
                + " days ("
                + dueDate
                + ").";
    }
}