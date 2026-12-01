package com.csit321g1.ana.aura.service;

import com.csit321g1.ana.aura.exception.BadRequestException;
import com.csit321g1.ana.aura.exception.ForbiddenException;

import com.csit321g1.ana.aura.model.WorkStatus;
import com.csit321g1.ana.aura.model.User;

public final class SubmissionLifecycle {

    public static final String REGISTERED_ADVISER =
            "REGISTERED_ADVISER";

    public static final String EXTERNAL_ADVISER =
            "EXTERNAL_ADVISER";

    private SubmissionLifecycle() {
    }

    // ==========================================
    // ACCOUNT AUTHORIZATION
    // ==========================================

    public static boolean isAdviser(User user) {

        return user != null
                && "adviser".equalsIgnoreCase(
                        user.getRole()
                );
    }

    public static void requireStudentSubmission(
            AccessService.ProjectAccess ctx
    ) {

        if (isAdviser(ctx.user())) {

            throw new ForbiddenException(
                    "Advisers review submissions. "
                    + "Only student team members "
                    + "can submit project work."
            );
        }
    }

    // ==========================================
    // INITIAL SECTION STATUS
    // ==========================================

    public static void requireInitialStatus(
            WorkStatus status
    ) {

        if (status != null
                && status != WorkStatus.PENDING) {

            throw new BadRequestException(
                    "New sections must start as Pending."
            );
        }
    }

    // ==========================================
    // SUBMISSION TRANSITIONS
    // ==========================================

    public static WorkStatus submissionStatus(
            WorkStatus current
    ) {

        if (current == WorkStatus.PENDING) {
            return WorkStatus.SUBMITTED;
        }

        if (current == WorkStatus.FOR_REVISION) {
            return WorkStatus.RESUBMITTED;
        }

        throw new BadRequestException(
                "This section cannot be submitted "
                + "in its current status."
        );
    }

    // ==========================================
    // REVIEW TRANSITIONS
    // ==========================================

    public static void requireReviewTransition(
            WorkStatus before,
            WorkStatus after
    ) {

        if (after == null) {

            throw new BadRequestException(
                    "A workflow status is required."
            );
        }

        if (before == after) {
            return;
        }

        if (after == WorkStatus.SUBMITTED
                || after == WorkStatus.RESUBMITTED) {

            throw new BadRequestException(
                    "Use the submission form to "
                    + "submit or resubmit project work."
            );
        }

        boolean awaitingReview =
                before == WorkStatus.SUBMITTED
                || before == WorkStatus.RESUBMITTED;

        boolean valid = switch (after) {

            case UNDER_REVIEW ->
                    awaitingReview;

            case FOR_REVISION ->
                    awaitingReview
                    || before == WorkStatus.UNDER_REVIEW;

            case APPROVED ->
                    awaitingReview
                    || before == WorkStatus.UNDER_REVIEW;

            default -> false;
        };

        if (!valid) {

            throw new BadRequestException(
                    "Invalid workflow transition from "
                    + before.getLabel()
                    + " to "
                    + after.getLabel()
                    + "."
            );
        }
    }

    // ==========================================
    // REVIEW AUTHORIZATION
    // ==========================================

    public static String requireReviewAuthority(
            AccessService.ProjectAccess ctx,
            boolean projectHasAdviser
    ) {

        if (isAdviser(ctx.user())
                && !ctx.isOwner()) {

            return REGISTERED_ADVISER;
        }

        if (projectHasAdviser) {

            throw new ForbiddenException(
                    "Only the registered project "
                    + "adviser can record review decisions."
            );
        }

        if (ctx.isOwner()
                && !isAdviser(ctx.user())) {

            return EXTERNAL_ADVISER;
        }

        throw new ForbiddenException(
                "Only the project owner can record "
                + "external adviser decisions when "
                + "no registered adviser participates."
        );
    }

    // ==========================================
    // TASK COMPLETION REQUIREMENTS
    // ==========================================

    public static void requireCompletedTasks(
            WorkStatus requestedStatus,
            int unfinished
    ) {

        boolean required =
                requestedStatus == WorkStatus.APPROVED
                || requestedStatus == WorkStatus.RESUBMITTED;

        if (!required || unfinished <= 0) {
            return;
        }

        String action =
                requestedStatus == WorkStatus.APPROVED
                        ? "approved"
                        : "resubmitted";

        throw new BadRequestException(
                "This section cannot be "
                + action
                + " because it has "
                + unfinished
                + " unfinished "
                + (unfinished == 1 ? "task" : "tasks")
                + ". Complete all active tasks first."
        );
    }
}