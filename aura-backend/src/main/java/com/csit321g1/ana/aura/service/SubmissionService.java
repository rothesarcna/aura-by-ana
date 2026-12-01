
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

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;
import java.util.stream.Collectors;

@Service
@Transactional
public class SubmissionService {

    private final SubmissionRepository submissions;
    private final ProjectComponentRepository components;
    private final AccessService access;
    private final HistoryService history;
    private final SnapshotService snapshots;

    public SubmissionService(
            SubmissionRepository submissions,
            ProjectComponentRepository components,
            AccessService access,
            HistoryService history,
            SnapshotService snapshots
    ) {

        this.submissions = submissions;
        this.components = components;
        this.access = access;
        this.history = history;
        this.snapshots = snapshots;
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
                access.require(projectId, userId);

        ProjectComponent component =
                access.component(
                        projectId,
                        componentId
                );

        WorkStatus before =
                component.getStatus();

        // Validate the workflow before saving
        // any submission or history records.
        validateSubmissionStatus(before);

        boolean resubmission =
                before == WorkStatus.FOR_REVISION;

        WorkStatus after =
                resubmission
                        ? WorkStatus.RESUBMITTED
                        : WorkStatus.SUBMITTED;

        // ======================================
        // VALIDATE SUBMISSION REFERENCE
        // ======================================

        String reference =
                Text.clean(req.reference());

        if (reference == null || reference.isBlank()) {

            throw new BadRequestException(
                    "A submission reference is required."
            );
        }

        // ======================================
        // VALIDATE REVISION TASK COMPLETION
        // ======================================

        ProjectSnapshot snap =
                snapshots.load(ctx.project());

        if (resubmission) {

            validateResubmission(
                    snap,
                    component
            );
        }

        // ======================================
        // DETERMINE SUBMISSION VERSION
        // ======================================

        int nextVersion =
                submissions
                        .findByComponent_Id(componentId)
                        .size() + 1;

        // ======================================
        // SAVE SUBMISSION
        // ======================================

        Submission submission =
                new Submission();

        submission.setComponent(component);

        submission.setSubmission_reference(
                reference
        );

        submission.setSubmission_notes(
                Text.clean(req.notes())
        );

        submission.setVersion_number(
                nextVersion
        );

        submission.setStatus(after);

        submission.setSubmitted_by(
                ctx.user()
        );

        submission =
                submissions.save(submission);

        // ======================================
        // UPDATE SECTION WORKFLOW STATUS
        // ======================================

        component.setStatus(after);

        // Never overwrite the legacy progress
        // column during submission.
        //
        // Progress is calculated dynamically
        // from actual revision task completion.

        components.save(component);

        // ======================================
        // RECORD SUBMISSION HISTORY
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
                        + submission.getVersion_number()
                        + ")"
        )
        .component(component)
        .values(
                before.getLabel(),
                after.getLabel()
        )
        .save();

        return toResponse(submission);
    }

    // ==========================================
    // VALIDATE WORKFLOW STATUS
    // ==========================================

    private void validateSubmissionStatus(
            WorkStatus status
    ) {

        if (status == WorkStatus.APPROVED) {

            throw new BadRequestException(
                    "This section has already been approved. "
                    + "Reopen it for revision before "
                    + "creating another submission."
            );
        }

        if (status == WorkStatus.UNDER_REVIEW) {

            throw new BadRequestException(
                    "This section is currently under review. "
                    + "Wait for the review decision before "
                    + "creating another submission."
            );
        }

        if (status == WorkStatus.SUBMITTED
                || status == WorkStatus.RESUBMITTED) {

            throw new BadRequestException(
                    "This section already has a pending "
                    + "submission. Wait for the review "
                    + "decision before submitting again."
            );
        }

        if (status != WorkStatus.PENDING
                && status != WorkStatus.FOR_REVISION) {

            throw new BadRequestException(
                    "This section cannot be submitted "
                    + "in its current status."
            );
        }
    }

    // ==========================================
    // VALIDATE RESUBMISSION COMPLETION
    // ==========================================

    private void validateResubmission(
            ProjectSnapshot snap,
            ProjectComponent component
    ) {

        int unfinished =
                snap.componentOpenTaskCount(
                        component.getId()
                );

        if (unfinished > 0) {

            throw new BadRequestException(
                    "This section cannot be resubmitted "
                    + "because it has "
                    + unfinished
                    + " unfinished "
                    + (
                            unfinished == 1
                                    ? "task"
                                    : "tasks"
                    )
                    + ". Complete all active revision "
                    + "tasks first."
            );
        }
    }

    // ==========================================
    // LIST PROJECT SUBMISSIONS
    // ==========================================

    @Transactional(readOnly = true)
    public List<SubmissionResponse> listForProject(
            Long userId,
            Long projectId
    ) {

        access.require(
                projectId,
                userId
        );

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
                )
                .map(this::toResponse)
                .collect(Collectors.toList());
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

                submission.getSubmitted_at()
        );
    }
}
