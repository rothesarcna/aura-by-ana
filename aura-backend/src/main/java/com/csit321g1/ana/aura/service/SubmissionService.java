
package com.csit321g1.ana.aura.service;

import com.csit321g1.ana.aura.dto.SubmissionDtos.SubmissionRequest;
import com.csit321g1.ana.aura.dto.SubmissionDtos.SubmissionResponse;

import com.csit321g1.ana.aura.exception.BadRequestException;

import com.csit321g1.ana.aura.model.HistoryType;
import com.csit321g1.ana.aura.model.ProjectComponent;
import com.csit321g1.ana.aura.model.Submission;
import com.csit321g1.ana.aura.model.WorkStatus;

import com.csit321g1.ana.aura.repository.ProjectComponentRepository;
import com.csit321g1.ana.aura.repository.SubmissionRepository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;
import java.util.Locale;

@Service
@Transactional
public class SubmissionService {

    private final SubmissionRepository submissions;
    private final ProjectComponentRepository components;
    private final AccessService access;
    private final HistoryService history;
    private final NotificationService notifications;
    private final SectionLockService sectionLocks;

    @PersistenceContext
    private EntityManager entityManager;

    public SubmissionService(
            SubmissionRepository submissions,
            ProjectComponentRepository components,
            AccessService access,
            HistoryService history,
            SectionLockService sectionLocks,
            NotificationService notifications
    ) {
        this.submissions = submissions;
        this.components = components;
        this.access = access;
        this.history = history;
        this.sectionLocks = sectionLocks;
        this.notifications = notifications;
    }

    // ==========================================
    // CREATE SUBMISSION OR RESUBMISSION
    // ==========================================

    public SubmissionResponse add(
            Long userId,
            Long projectId,
            Long componentId,
            SubmissionRequest req
    ) {

        AccessService.ProjectAccess ctx =
                access.requireStudent(projectId, userId);

        // ======================================
        // VALIDATE SUBMISSION REFERENCE
        // ======================================

        String reference = Text.clean(req.reference());

        if (reference == null || reference.isBlank()) {
            throw new BadRequestException(
                    "A submission reference is required."
            );
        }

        if (reference.length() > 500) {
            throw new BadRequestException(
                    "The submission reference cannot "
                    + "exceed 500 characters."
            );
        }

        try {
            java.net.URI uri = java.net.URI.create(reference);
            if (!("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme()))
                    || uri.getHost() == null || uri.getUserInfo() != null) {
                throw new IllegalArgumentException("Invalid document link");
            }
        } catch (IllegalArgumentException ex) {
            throw new BadRequestException("Enter a valid HTTP or HTTPS document link.");
        }

        String notes = Text.clean(req.notes());

        if (notes != null && notes.length() > 2000) {
            throw new BadRequestException(
                    "Submission notes cannot exceed "
                    + "2000 characters."
            );
        }

        // ======================================
        // ACQUIRE SHARED SECTION LOCK
        // ======================================

        ProjectComponent component =
                sectionLocks.lockActiveSection(
                        projectId,
                        componentId
                );

        // Read the current status only after
        // acquiring and refreshing the section lock.

        WorkStatus before = component.getStatus();

        WorkStatus after =
                SubmissionLifecycle.submissionStatus(before);

        boolean resubmission =
                after == WorkStatus.RESUBMITTED;

        // ======================================
        // VERIFY TASK COMPLETION
        // ======================================

        if (resubmission) {

            int unfinished =
                    sectionLocks.countUnfinishedTasks(
                            component
                    );

            SubmissionLifecycle.requireCompletedTasks(
                    after,
                    unfinished
            );
        }

        // ======================================
        // LOAD CURRENT SUBMISSION HISTORY
        // ======================================

        List<Submission> versions =
                submissions.findVersionHistoryForUpdate(
                        componentId
                );

        // Refresh managed entities so workflow
        // decisions use their current persisted state.

        for (Submission version : versions) {

            entityManager.refresh(
                    version,
                    LockModeType.PESSIMISTIC_WRITE
            );
        }

        Submission latest =
                versions.isEmpty()
                        ? null
                        : versions.get(0);

        // ======================================
        // VALIDATE SUBMISSION HISTORY
        // ======================================

        if (!resubmission && latest != null) {

            throw new BadRequestException(
                    "This section already has submission "
                    + "history. Its workflow status must "
                    + "be reconciled before submitting again."
            );
        }

        if (resubmission && latest == null) {

            throw new BadRequestException(
                    "No previous submission was found. "
                    + "The section's submission history "
                    + "must be reconciled first."
            );
        }

        if (resubmission
                && latest.getStatus()
                        != WorkStatus.FOR_REVISION) {

            throw new BadRequestException(
                    "The latest submission must be "
                    + "marked For Revision before "
                    + "a new version can be submitted."
            );
        }

        // ======================================
        // DETERMINE NEXT VERSION
        // ======================================

        // Version allocation is protected by
        // the shared section write lock.

        if (resubmission && !sectionLocks.hasRevisionTask(component, latest.getId())) {
            throw new BadRequestException("Create at least one task from the latest submission feedback before resubmitting.");
        }

        int nextVersion =
                versions.stream()
                        .mapToInt(Submission::getVersion_number)
                        .max()
                        .orElse(0) + 1;

        // ======================================
        // PERSIST SUBMISSION
        // ======================================

        Submission submission = new Submission();

        submission.setComponent(component);

        submission.setSubmission_reference(reference);

        submission.setSubmission_notes(notes);

        submission.setVersion_number(nextVersion);

        submission.setStatus(after);

        submission.setSubmitted_by(ctx.user());

        submission = submissions.save(submission);

        // ======================================
        // SYNCHRONIZE SECTION STATUS
        // ======================================

        component.setStatus(after);

        // Automatic progress remains calculated
        // from active revision tasks.

        components.save(component);

        // ======================================
        // RECORD HISTORY
        // ======================================

        String action =
                resubmission
                        ? "Resubmitted"
                        : "Submitted";

        history.entry(
                ctx.project(),
                ctx.user(),
                HistoryType.STATUS_CHANGE,
                action
                        + " \""
                        + component.getName()
                        + "\" (version "
                        + nextVersion
                        + ")"
        )
        .component(component)
        .values(
                before.getLabel(),
                after.getLabel()
        )
        .save();

        // ======================================
        // NOTIFY PROJECT MEMBERS
        // ======================================

        notifications.notifyProject(
                ctx.project(),
                ctx.user(),
                resubmission
                        ? "WORK_RESUBMITTED"
                        : "WORK_SUBMITTED",
                ctx.user().getFullName()
                        + " "
                        + action.toLowerCase(Locale.ROOT)
                        + " "
                        + component.getName()
                        + " (version "
                        + nextVersion
                        + ").",
                "SUBMISSION",
                submission.getId()
        );

        return toResponse(submission);
    }

    // ==========================================
    // LIST PROJECT SUBMISSIONS
    // ==========================================

    @Transactional(readOnly = true)
    public List<SubmissionResponse> listForProject(
            Long userId,
            Long projectId
    ) {

        access.require(projectId, userId);

        return submissions
                .findByComponent_Project_Id(projectId)
                .stream()
                .sorted(
                        Comparator.comparing(
                                Submission::getSubmitted_at,
                                Comparator.nullsLast(
                                        Comparator.reverseOrder()
                                )
                        )
                        .thenComparing(
                                Submission::getId,
                                Comparator.reverseOrder()
                        )
                )
                .map(this::toResponse)
                .toList();
    }

    // ==========================================
    // MAP SUBMISSION RESPONSE
    // ==========================================

    private SubmissionResponse toResponse(
            Submission submission
    ) {

        return new SubmissionResponse(

                submission.getId(),

                submission.getComponent().getId(),

                submission.getVersion_number(),

                submission.getSubmission_reference(),

                submission.getSubmission_notes(),

                submission.getStatus(),

                submission.getSubmitted_by() == null
                        ? null
                        : submission
                                .getSubmitted_by()
                                .getFullName(),

                submission.getSubmitted_at(),

                submission.getSubmitted_by() == null
                        ? null
                        : submission
                                .getSubmitted_by()
                                .getId(),

                submission.getReviewedBy() == null
                        ? null
                        : submission
                                .getReviewedBy()
                                .getId(),

                submission.getReviewedBy() == null
                        ? null
                        : submission
                                .getReviewedBy()
                                .getFullName(),

                submission.getReviewerName(),

                submission.getReviewSource(),

                submission.getReviewNotes(),

                submission.getReviewedAt()
        );
    }
}
