
package com.csit321g1.ana.aura.service;

import com.csit321g1.ana.aura.dto.HistoryDtos.HistoryResponse;
import com.csit321g1.ana.aura.dto.HistoryDtos.RevisionRequest;
import com.csit321g1.ana.aura.exception.BadRequestException;
import com.csit321g1.ana.aura.model.Feedback;
import com.csit321g1.ana.aura.model.HistoryEntry;
import com.csit321g1.ana.aura.model.HistoryType;
import com.csit321g1.ana.aura.model.Project;
import com.csit321g1.ana.aura.model.ProjectComponent;
import com.csit321g1.ana.aura.model.RevisionTask;
import com.csit321g1.ana.aura.model.User;
import com.csit321g1.ana.aura.repository.HistoryEntryRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneId;

import java.util.List;
import java.util.Objects;
import java.util.stream.Collectors;

/**
 * Maintains the project's append-only history.
 *
 * Historical records cannot be edited or deleted.
 * New revision records must reference valid,
 * consistent project relationships.
 */
@Service
@Transactional
public class HistoryService {

    // ==========================================
    // HISTORY ENTRY BUILDER
    // ==========================================

    public class EntryBuilder {

        private final HistoryEntry entry =
                new HistoryEntry();

        private EntryBuilder(
                Project project,
                User actor,
                HistoryType type,
                String message
        ) {

            entry.setProject(project);

            entry.setActor_id(actor);

            entry.setActorName(
                    actor == null
                            ? null
                            : actor.getFullName()
            );

            entry.setType(type);

            entry.setMessage(message);
        }

        public EntryBuilder component(
                ProjectComponent component
        ) {

            entry.setComponent_id(component);

            return this;
        }

        public EntryBuilder feedback(
                Feedback feedback
        ) {

            entry.setFeedback_id(feedback);

            return this;
        }

        public EntryBuilder task(
                RevisionTask task
        ) {

            entry.setTask_id(task);

            return this;
        }

        public EntryBuilder values(
                String oldValue,
                String newValue
        ) {

            entry.setOldValue(oldValue);

            entry.setNewValue(newValue);

            return this;
        }

        public HistoryEntry save() {

            return repository.save(entry);
        }
    }

    // ==========================================
    // DEPENDENCIES
    // ==========================================

    private final HistoryEntryRepository repository;

    private final AccessService access;

    public HistoryService(
            HistoryEntryRepository repository,
            AccessService access
    ) {

        this.repository = repository;

        this.access = access;
    }

    // ==========================================
    // CREATE HISTORY ENTRY
    // ==========================================

    public EntryBuilder entry(
            Project project,
            User actor,
            HistoryType type,
            String message
    ) {

        return new EntryBuilder(
                project,
                actor,
                type,
                message
        );
    }

    // ==========================================
    // LIST AND FILTER HISTORY
    // ==========================================

    @Transactional(readOnly = true)
    public List<HistoryResponse> list(
            Long userId,
            Long projectId,
            String type,
            Long componentId,
            Long feedbackId,
            Long taskId,
            LocalDate from,
            LocalDate to,
            String q
    ) {

        access.require(projectId, userId);

        HistoryType wantedType =
                Filters.parseEnum(
                        HistoryType.class,
                        "type",
                        type
                );

        Filters.checkRange(from, to);

        ZoneId zone =
                ZoneId.systemDefault();

        return repository
                .findByProjectIdOrderByCreatedAtDescIdDesc(
                        projectId
                )

                .stream()

                .filter(e ->
                        wantedType == null
                        || e.getType() == wantedType
                )

                .filter(e ->
                        componentId == null

                        || (
                            e.getComponent_id() != null

                            && componentId.equals(
                                e.getComponent_id().getId()
                            )
                        )
                )

                .filter(e ->
                        feedbackId == null

                        || (
                            e.getFeedback_id() != null

                            && feedbackId.equals(
                                e.getFeedback_id().getId()
                            )
                        )
                )

                .filter(e ->
                        taskId == null

                        || (
                            e.getTask_id() != null

                            && taskId.equals(
                                e.getTask_id().getId()
                            )
                        )
                )

                .filter(e ->
                        Filters.inRange(
                            e.getCreatedAt() == null

                                ? null

                                : e.getCreatedAt()
                                    .atZone(zone)
                                    .toLocalDate(),

                            from,
                            to
                        )
                )

                .filter(e ->
                        Filters.matches(
                            q,
                            e.getMessage(),
                            e.getActorName()
                        )
                )

                .map(this::toResponse)

                .collect(Collectors.toList());
    }

    // ==========================================
    // RECORD ACADEMIC REVISION
    // ==========================================

    public HistoryResponse recordRevision(
            Long userId,
            Long projectId,
            RevisionRequest req
    ) {

        AccessService.ProjectAccess ctx =
                access.requireStudent(projectId, userId);

        // A revision must belong to an actual
        // academic section, feedback or task.

        if (req.feedbackId() == null
                && req.taskId() == null
                && req.componentId() == null) {

            throw new BadRequestException(
                    "Give a feedbackId, taskId "
                    + "or componentId for the revision."
            );
        }

        // Resolve explicitly supplied relationships.

        Feedback feedback =
                req.feedbackId() == null

                        ? null

                        : access.feedback(
                            projectId,
                            req.feedbackId()
                        );

        RevisionTask task =
                req.taskId() == null

                        ? null

                        : access.task(
                            projectId,
                            req.taskId()
                        );

        ProjectComponent component =
                req.componentId() == null

                        ? null

                        : access.component(
                            projectId,
                            req.componentId()
                        );

        // ======================================
        // VALIDATE TASK RELATIONSHIP
        // ======================================

        if (task != null) {

            if (task.isArchived()) {

                throw new BadRequestException(
                        "A revision cannot be recorded "
                        + "against an archived task."
                );
            }

            if (task.getProject() == null
                    || !Objects.equals(
                            task.getProject().getId(),
                            projectId
                    )) {

                throw new BadRequestException(
                        "The task does not belong "
                        + "to this project."
                );
            }

            requireActiveComponent(
                    projectId,
                    task.getComponent_id()
            );

            Feedback taskFeedback =
                    task.getFeedback_id();

            // Automatically derive the original
            // feedback when only a task is supplied.

            if (feedback == null) {

                feedback = taskFeedback;

            } else {

                // General tasks cannot be associated
                // with arbitrary feedback records.

                if (taskFeedback == null) {

                    throw new BadRequestException(
                            "This is a general task "
                            + "and is not linked "
                            + "to any feedback."
                    );
                }

                // Preserve the exact original
                // feedback version relationship.

                if (!Objects.equals(
                        taskFeedback.getId(),
                        feedback.getId()
                )) {

                    throw new BadRequestException(
                            "That task belongs to "
                            + "a different feedback record."
                    );
                }
            }

            // Validate the explicitly selected section
            // against the task's actual section.

            component = mergeComponent(
                    component,
                    task.getComponent_id()
            );
        }

        // ======================================
        // VALIDATE FEEDBACK RELATIONSHIP
        // ======================================

        if (feedback != null) {

            FeedbackLifecycle.requireActiveSection(
                    feedback
            );

            if (feedback.getProject() == null
                    || !Objects.equals(
                            feedback.getProject().getId(),
                            projectId
                    )) {

                throw new BadRequestException(
                        "The feedback does not belong "
                        + "to this project."
                );
            }

            requireActiveComponent(
                    projectId,
                    feedback.getComponent_id()
            );

            // A task and its feedback must belong
            // to the same academic section.

            component = mergeComponent(
                    component,
                    feedback.getComponent_id()
            );

            // Historical feedback remains immutable.
            // Append-only revision records may reference
            // any valid feedback version, including
            // superseded versions.
            //
            // Recording a revision documents work.
            // It does not modify the original feedback.
        }

        // Every revision must ultimately belong
        // to a valid, active project section.

        requireActiveComponent(
                projectId,
                component
        );

        // ======================================
        // VALIDATE REVISION SUMMARY
        // ======================================

        String summary =
                req.summary() == null

                        ? ""

                        : req.summary().trim();

        if (summary.isBlank()) {

            throw new BadRequestException(
                    "Describe the changes made "
                    + "before recording a revision."
            );
        }

        // ======================================
        // SAVE APPEND-ONLY REVISION RECORD
        // ======================================

        String message =
                "Revision on \""
                + component.getName()
                + "\": "
                + summary;

        HistoryEntry saved =
                entry(
                    ctx.project(),
                    ctx.user(),
                    HistoryType.REVISION,
                    message
                )

                .component(component)

                .feedback(feedback)

                .task(task)

                .save();

        return toResponse(saved);
    }

    // ==========================================
    // COMPONENT RELATIONSHIP VALIDATION
    // ==========================================

    private void requireActiveComponent(
            Long projectId,
            ProjectComponent component
    ) {

        if (component == null) {

            throw new BadRequestException(
                    "The revision must belong "
                    + "to a valid project section."
            );
        }

        if (component.isArchived()) {

            throw new BadRequestException(
                    "A revision cannot be recorded "
                    + "on an archived section."
            );
        }

        if (component.getProject() == null
                || !Objects.equals(
                        component.getProject().getId(),
                        projectId
                )) {

            throw new BadRequestException(
                    "The section does not belong "
                    + "to this project."
            );
        }
    }

    // ==========================================
    // CONSISTENT COMPONENT DERIVATION
    // ==========================================

    private ProjectComponent mergeComponent(
            ProjectComponent selected,
            ProjectComponent derived
    ) {

        if (derived == null) {

            throw new BadRequestException(
                    "The feedback or task has "
                    + "no valid project section."
            );
        }

        if (selected != null
                && !Objects.equals(
                        selected.getId(),
                        derived.getId()
                )) {

            throw new BadRequestException(
                    "The component does not match "
                    + "the feedback or task."
            );
        }

        return selected == null

                ? derived

                : selected;
    }

    // ==========================================
    // HISTORY RESPONSE MAPPING
    // ==========================================

    private HistoryResponse toResponse(
            HistoryEntry e
    ) {

        return new HistoryResponse(
                e.getId(),

                e.getType(),

                e.getMessage(),

                e.getComponent_id() == null
                        ? null
                        : e.getComponent_id().getId(),

                e.getComponent_id() == null
                        ? null
                        : e.getComponent_id().getName(),

                e.getFeedback_id() == null
                        ? null
                        : e.getFeedback_id().getId(),

                e.getTask_id() == null
                        ? null
                        : e.getTask_id().getId(),

                e.getOldValue(),

                e.getNewValue(),

                e.getActor_id() == null
                        ? null
                        : e.getActor_id().getId(),

                e.getActorName(),

                e.getCreatedAt()
        );
    }
}
