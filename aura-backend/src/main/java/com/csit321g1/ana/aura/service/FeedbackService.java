package com.csit321g1.ana.aura.service;

import com.csit321g1.ana.aura.dto.FeedbackDtos.FeedbackDetailResponse;
import com.csit321g1.ana.aura.dto.FeedbackDtos.FeedbackRequest;
import com.csit321g1.ana.aura.dto.FeedbackDtos.FeedbackResponse;
import com.csit321g1.ana.aura.dto.FeedbackDtos.FeedbackStatusRequest;
import com.csit321g1.ana.aura.dto.FeedbackDtos.ReplyRequest;
import com.csit321g1.ana.aura.dto.FeedbackDtos.ReplyResponse;
import com.csit321g1.ana.aura.dto.FeedbackDtos.ReviseRequest;
import com.csit321g1.ana.aura.dto.FeedbackDtos.VersionSummary;

import com.csit321g1.ana.aura.dto.TaskDtos.TaskResponse;

import com.csit321g1.ana.aura.exception.BadRequestException;
import com.csit321g1.ana.aura.exception.ForbiddenException;

import com.csit321g1.ana.aura.model.Feedback;
import com.csit321g1.ana.aura.model.FeedbackReply;
import com.csit321g1.ana.aura.model.FeedbackStatus;
import com.csit321g1.ana.aura.model.FeedbackType;
import com.csit321g1.ana.aura.model.HistoryType;
import com.csit321g1.ana.aura.model.ProjectComponent;
import com.csit321g1.ana.aura.model.RevisionTask;
import com.csit321g1.ana.aura.model.Submission;
import com.csit321g1.ana.aura.model.WorkStatus;

import com.csit321g1.ana.aura.repository.FeedbackReplyRepository;
import com.csit321g1.ana.aura.repository.FeedbackRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Propagation;

import java.time.Instant;
import java.time.LocalDate;

import java.util.Comparator;
import java.util.List;
import java.util.Objects;

import java.util.stream.Collectors;

@Service
@Transactional
public class FeedbackService {

    // ==========================================
    // DEPENDENCIES
    // ==========================================

    private final FeedbackRepository feedbackRepo;

    private final FeedbackReplyRepository replies;

    private final AccessService access;

    private final SnapshotService snapshots;

    private final HistoryService history;

    private final NotificationService notifications;

    public FeedbackService(
            FeedbackRepository feedbackRepo,
            FeedbackReplyRepository replies,
            AccessService access,
            SnapshotService snapshots,
            HistoryService history,
            NotificationService notifications
    ) {

        this.feedbackRepo = feedbackRepo;
        this.replies = replies;
        this.access = access;
        this.snapshots = snapshots;
        this.history = history;
        this.notifications = notifications;
    }

    // ==========================================
    // CREATE FEEDBACK
    // ==========================================

    public FeedbackResponse create(
            Long userId,
            Long projectId,
            FeedbackRequest req
    ) {

        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

        ProjectComponent component =
                access.component(
                        projectId,
                        req.componentId()
                );

        if (component.isArchived()) {

            throw new BadRequestException(
                    "Feedback cannot be recorded "
                    + "on an archived section."
            );
        }

        String text = requireText(req.text());

        FeedbackType type =
                req.type() == null
                        ? FeedbackType.FEEDBACK
                        : req.type();

        // Optional clarification relationship.

        Feedback target = null;

        if (req.clarifiesFeedbackId() != null) {

            target = access.feedback(
                    projectId,
                    req.clarifiesFeedbackId()
            );

            FeedbackLifecycle.requireActiveSection(
                    target
            );

            if (!Objects.equals(
                    target.getComponent_id().getId(),
                    component.getId()
            )) {

                throw new BadRequestException(
                        "The question must be about "
                        + "feedback on the same component."
                );
            }

            type = FeedbackType.CLARIFICATION;
        }

        // Official feedback and questions use the authenticated identity.
        boolean instructor = "adviser".equalsIgnoreCase(ctx.user().getRole());
        if (type == FeedbackType.CLARIFICATION && instructor) {
            throw new ForbiddenException("Instructors respond to clarification questions using replies.");
        }
        String givenBy = instructor || type == FeedbackType.CLARIFICATION
                ? ctx.user().getFullName()
                : Text.clean(req.givenBy());
        if (givenBy == null) {
            givenBy = ctx.project().getAdviser();
        }

        Feedback feedback = persistFeedback(
                ctx,
                component,
                type,
                text,
                givenBy,
                req.receivedOn(),
                target,
                null,
                true
        );

        return snapshots
                .load(ctx.project())
                .toFeedback(feedback);
    }

    // ==========================================
    // SUBMISSION REVIEW FEEDBACK
    // ==========================================

    /**
     * Records revision instructions from an authorized
     * submission review.
     *
     * The caller must hold the section lock and execute
     * this operation inside the review transaction.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    Feedback createFromSubmissionReview(
            AccessService.ProjectAccess ctx,
            Submission submission
    ) {

        if (submission == null
                || submission.getId() == null
                || submission.getComponent() == null) {

            throw new BadRequestException(
                    "A valid submission is required."
            );
        }

        ProjectComponent component =
                submission.getComponent();

        if (component.isArchived()
                || component.getProject() == null
                || !Objects.equals(
                        component.getProject().getId(),
                        ctx.project().getId()
                )) {

            throw new BadRequestException(
                    "The submission does not belong "
                    + "to an active section in this project."
            );
        }

        if (submission.getStatus()
                != WorkStatus.FOR_REVISION) {

            throw new BadRequestException(
                    "Only submissions requiring revisions "
                    + "can generate review feedback."
            );
        }

        if (submission.getReviewedBy() == null
                || !Objects.equals(
                        submission.getReviewedBy().getId(),
                        ctx.user().getId()
                )) {

            throw new ForbiddenException(
                    "The review recorder does not match "
                    + "the authenticated account."
            );
        }

        String text =
                requireText(submission.getReviewNotes());

        String reviewSource =
                submission.getReviewSource();

        String givenBy;

        if (SubmissionLifecycle.REGISTERED_ADVISER
                .equals(reviewSource)) {

            if (!SubmissionLifecycle.isAdviser(ctx.user())) {

                throw new ForbiddenException(
                        "Only an authorized adviser "
                        + "can record official review feedback."
                );
            }

            givenBy = ctx.user().getFullName();

        } else if (SubmissionLifecycle.EXTERNAL_ADVISER
                .equals(reviewSource)) {

            if (!ctx.isOwner()
                    || !"student".equalsIgnoreCase(
                            ctx.user().getRole()
                    )) {

                throw new ForbiddenException(
                        "Only the student project owner "
                        + "can record external review feedback."
                );
            }

            givenBy = Text.clean(
                    submission.getReviewerName()
            );

            if (givenBy == null || givenBy.isBlank()) {

                throw new BadRequestException(
                        "External review feedback requires "
                        + "a recorded reviewer name."
                );
            }

        } else {

            throw new BadRequestException(
                    "Invalid submission review source."
            );
        }

        if (feedbackRepo
                .existsByProjectIdAndSourceSubmission_Id(
                        ctx.project().getId(),
                        submission.getId()
                )) {

            throw new BadRequestException(
                    "Revision feedback already exists "
                    + "for this submission."
            );
        }

        return persistFeedback(
                ctx,
                component,
                FeedbackType.FEEDBACK,
                text,
                givenBy,
                LocalDate.now(),
                null,
                submission,
                false
        );
    }

    // ==========================================
    // SHARED FEEDBACK PERSISTENCE
    // ==========================================

    private Feedback persistFeedback(
            AccessService.ProjectAccess ctx,
            ProjectComponent component,
            FeedbackType type,
            String text,
            String givenBy,
            LocalDate receivedOn,
            Feedback clarificationTarget,
            Submission sourceSubmission,
            boolean notify
    ) {

        Feedback feedback = new Feedback();

        feedback.setProject(ctx.project());

        feedback.setComponent_id(component);

        feedback.setType(type);

        feedback.setText(text);

        feedback.setGivenBy(givenBy);

        feedback.setReceivedOn(
                receivedOn == null
                        ? LocalDate.now()
                        : receivedOn
        );

        feedback.setStatus(FeedbackStatus.OPEN);

        feedback.setVersionNumber(1);

        feedback.setRecorded_by_id(ctx.user());

        feedback.setClarifiesFeedback(
                clarificationTarget
        );

        feedback.setSourceSubmission(
                sourceSubmission
        );

        feedback = feedbackRepo.save(feedback);

        String label =
                sourceSubmission != null
                        ? "Submission review feedback"
                        : type == FeedbackType.CLARIFICATION
                            ? "Clarification question"
                            : "Feedback";

        String submissionContext =
                sourceSubmission == null
                        ? ""
                        : " (submission v"
                            + sourceSubmission.getVersion_number()
                            + ")";

        history.entry(
                    ctx.project(),
                    ctx.user(),
                    HistoryType.FEEDBACK,

                    label
                    + " recorded on \""
                    + component.getName()
                    + "\""
                    + submissionContext
                    + ": "
                    + Text.snippet(
                            feedback.getText(),
                            120
                    )
                )

                .component(component)

                .feedback(feedback)

                .save();

        if (notify) {

            notifications.notifyProject(
                    ctx.project(),
                    ctx.user(),

                    type == FeedbackType.CLARIFICATION
                            ? "CLARIFICATION"
                            : "NEW_FEEDBACK",

                    label
                    + " on \""
                    + component.getName()
                    + "\": "
                    + Text.snippet(
                            feedback.getText(),
                            80
                    ),
                "FEEDBACK",
                feedback.getId()
            );
        }

        return feedback;
    }

    // ==========================================
    // LIST AND FILTER FEEDBACK
    // ==========================================

    @Transactional(readOnly = true)
    public List<FeedbackResponse> list(
            Long userId,
            Long projectId,
            Long componentId,
            String status,
            String type,
            LocalDate from,
            LocalDate to,
            String q,
            boolean includeSuperseded
    ) {

        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

        FeedbackStatus wantedStatus =
                Filters.parseEnum(
                        FeedbackStatus.class,
                        "status",
                        status
                );

        FeedbackType wantedType =
                Filters.parseEnum(
                        FeedbackType.class,
                        "type",
                        type
                );

        Filters.checkRange(from, to);

        ProjectSnapshot snap =
                snapshots.load(ctx.project());

        return snap.feedback().stream()

                .filter(feedback ->
                        componentId == null
                        || Objects.equals(
                            feedback.getComponent_id().getId(),
                            componentId
                        )
                )

                .filter(feedback ->
                        wantedStatus != null

                            ? feedback.getStatus()
                                == wantedStatus

                            : includeSuperseded
                                || feedback.getStatus()
                                    != FeedbackStatus.SUPERSEDED
                )

                .filter(feedback ->
                        wantedType == null
                        || feedback.getType() == wantedType
                )

                .filter(feedback ->
                        Filters.inRange(
                            feedback.getReceivedOn(),
                            from,
                            to
                        )
                )

                .filter(feedback ->
                        Filters.matches(
                            q,
                            feedback.getText(),
                            feedback.getGivenBy()
                        )
                )

                .sorted(
                        Comparator.comparing(
                            Feedback::getReceivedOn,

                            Comparator.nullsLast(
                                Comparator
                                    .<LocalDate>reverseOrder()
                            )
                        )

                        .thenComparing(
                            Feedback::getId,
                            Comparator.reverseOrder()
                        )
                )

                .map(snap::toFeedback)

                .collect(Collectors.toList());
    }

    // ==========================================
    // FEEDBACK DETAILS
    // ==========================================

    @Transactional(readOnly = true)
    public FeedbackDetailResponse get(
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

        return detail(snap, feedback);
    }

    // ==========================================
    // CREATE NEW FEEDBACK VERSION
    // ==========================================

    public FeedbackDetailResponse revise(
            Long userId,
            Long projectId,
            Long feedbackId,
            ReviseRequest req
    ) {

        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

        Feedback old =
                access.feedback(
                        projectId,
                        feedbackId
                );

        boolean instructor = "adviser".equalsIgnoreCase(ctx.user().getRole());
        var recorder = old.getRecorded_by_id();
        boolean official = recorder != null
                && "adviser".equalsIgnoreCase(recorder.getRole());
        boolean sameAuthor = recorder != null
                && Objects.equals(recorder.getId(), ctx.user().getId());
        if ((official || old.getType() == FeedbackType.CLARIFICATION) && !sameAuthor) {
            throw new ForbiddenException("Only the original author can revise this record.");
        }
        if (instructor && old.getType() == FeedbackType.CLARIFICATION) {
            throw new ForbiddenException("Respond to clarification questions using replies.");
        }

        FeedbackLifecycle.requireEditable(old);

        List<Feedback> existingChain =
                versionChain(old);

        Feedback latest =
                existingChain.get(
                        existingChain.size() - 1
                );

        if (!Objects.equals(
                latest.getId(),
                old.getId()
        )) {

            throw new BadRequestException(
                    "This feedback was already replaced "
                    + "by a newer version. "
                    + "Revise the latest version."
            );
        }

        String revisedText =
                requireText(req.text());

        if (Objects.equals(
                revisedText,
                old.getText().trim()
        )) {

            throw new BadRequestException(
                    "The new instructions must be "
                    + "different from the current version."
            );
        }

        String givenBy = instructor || old.getType() == FeedbackType.CLARIFICATION
                ? ctx.user().getFullName()
                : Text.clean(req.givenBy());
        if (givenBy == null) {
            givenBy = old.getGivenBy();
        }

        Feedback next = new Feedback();

        next.setProject(old.getProject());

        next.setComponent_id(
                old.getComponent_id()
        );

        next.setType(old.getType());

        next.setText(revisedText);

        next.setGivenBy(givenBy);

        next.setReceivedOn(
                req.receivedOn() == null
                        ? LocalDate.now()
                        : req.receivedOn()
        );

        next.setStatus(FeedbackStatus.OPEN);

        next.setVersionNumber(
                old.getVersionNumber() + 1
        );

        next.setPreviousFeedback(old);

        next.setSourceSubmission(
                old.getSourceSubmission()
        );

        next.setRecorded_by_id(ctx.user());

        // Preserve the original clarification link.

        next.setClarifiesFeedback(
                old.getClarifiesFeedback()
        );

        next = feedbackRepo.save(next);

        // Preserve the old instructions and tasks.

        old.setStatus(
                FeedbackStatus.SUPERSEDED
        );

        feedbackRepo.save(old);

        ProjectSnapshot snap =
                snapshots.load(ctx.project());

        List<RevisionTask> linked =
                FeedbackLifecycle.linkedTasks(
                        next,
                        versionChain(next),
                        snap.tasks()
                );

        long unfinished =
                FeedbackLifecycle.unfinishedCount(
                        linked
                );

        String reason =
                Text.clean(req.reason());

        String message =
                "Instructions changed on \""
                + old.getComponent_id().getName()
                + "\" (version "
                + old.getVersionNumber()
                + " \u2192 "
                + next.getVersionNumber()
                + ")"

                + (
                    reason == null
                            ? ""
                            : ": " + reason
                )

                + (
                    unfinished == 0

                        ? ""

                        : ". "
                            + unfinished
                            + " unfinished task(s) remain "
                            + "linked to earlier versions"
                );

        history.entry(
                    ctx.project(),
                    ctx.user(),
                    HistoryType.FEEDBACK,
                    message
                )

                .component(
                        old.getComponent_id()
                )

                .feedback(next)

                .values(
                        "v" + old.getVersionNumber(),
                        "v" + next.getVersionNumber()
                )

                .save();

        return detail(snap, next);
    }

    // ==========================================
    // RESOLVE OR REOPEN FEEDBACK
    // ==========================================

    public FeedbackResponse setStatus(
            Long userId,
            Long projectId,
            Long feedbackId,
            FeedbackStatusRequest req
    ) {

        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

        Feedback feedback =
                access.feedback(
                        projectId,
                        feedbackId
                );

        FeedbackLifecycle.requireEditable(
                feedback
        );

        FeedbackStatus requestedStatus =
                req.status();

        if (requestedStatus == null) {

            throw new BadRequestException(
                    "Feedback status is required."
            );
        }

        if (requestedStatus
                == FeedbackStatus.SUPERSEDED) {

            throw new BadRequestException(
                    "Superseded is set automatically "
                    + "when you revise feedback."
            );
        }

        ProjectSnapshot snap =
                snapshots.load(ctx.project());

        List<Feedback> chain =
                versionChain(feedback);

        Feedback latest =
                chain.get(chain.size() - 1);

        if (!Objects.equals(
                latest.getId(),
                feedback.getId()
        )) {

            throw new BadRequestException(
                    "Only the latest feedback version "
                    + "can be changed."
            );
        }

        // Resolution requires every active linked task
        // across the entire version chain to be done.

        if (requestedStatus
                == FeedbackStatus.RESOLVED) {

            List<RevisionTask> linked =
                    FeedbackLifecycle.linkedTasks(
                            feedback,
                            chain,
                            snap.tasks()
                    );

            FeedbackLifecycle.requireResolvable(
                    feedback,
                    linked
            );
        }

        FeedbackStatus before =
                feedback.getStatus();

        if (before == requestedStatus) {

            return snap.toFeedback(feedback);
        }

        feedback.setStatus(requestedStatus);

        feedback.setResolvedAt(
                requestedStatus
                        == FeedbackStatus.RESOLVED

                        ? Instant.now()

                        : null
        );

        feedbackRepo.save(feedback);

        String action =
                requestedStatus
                        == FeedbackStatus.RESOLVED

                        ? "Resolved"

                        : "Reopened";

        history.entry(
                    ctx.project(),
                    ctx.user(),
                    HistoryType.STATUS_CHANGE,

                    action
                    + " feedback on \""
                    + feedback.getComponent_id().getName()
                    + "\": "
                    + Text.snippet(
                            feedback.getText(),
                            100
                    )
                )

                .component(
                        feedback.getComponent_id()
                )

                .feedback(feedback)

                .values(
                        before.getLabel(),
                        requestedStatus.getLabel()
                )

                .save();

        return snapshots
                .load(ctx.project())
                .toFeedback(feedback);
    }

    // ==========================================
    // ADD FEEDBACK OR CLARIFICATION REPLY
    // ==========================================

    public ReplyResponse addReply(
            Long userId,
            Long projectId,
            Long feedbackId,
            ReplyRequest req
    ) {

        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

        Feedback feedback =
                access.feedback(
                        projectId,
                        feedbackId
                );

        FeedbackLifecycle.requireEditable(
                feedback
        );

        String text =
                requireText(req.text());

        FeedbackReply reply =
                new FeedbackReply();

        reply.setFeedback(feedback);

        reply.setAuthor_id(ctx.user());

        reply.setAuthorName(
                ctx.user().getFullName()
        );

        reply.setText(text);

        reply = replies.save(reply);

        String what =
                feedback.getType()
                        == FeedbackType.CLARIFICATION

                        ? "clarification"

                        : "feedback";

        history.entry(
                    ctx.project(),
                    ctx.user(),
                    HistoryType.FEEDBACK,

                    "Added a note to "
                    + what
                    + " on \""
                    + feedback.getComponent_id().getName()
                    + "\": "
                    + Text.snippet(
                            reply.getText(),
                            100
                    )
                )

                .component(
                        feedback.getComponent_id()
                )

                .feedback(feedback)

                .save();

        return toReply(reply);
    }

    // ==========================================
    // FEEDBACK DETAIL RESPONSE
    // ==========================================

    private FeedbackDetailResponse detail(
            ProjectSnapshot snap,
            Feedback feedback
    ) {

        List<Feedback> chain =
                versionChain(feedback);

        // Current feedback shows all active tasks
        // across its version history.
        //
        // Historical feedback shows only its
        // original directly linked tasks.

        List<RevisionTask> linked =
                feedback.getStatus()
                        == FeedbackStatus.SUPERSEDED

                        ? snap.tasksOf(feedback.getId())

                        : FeedbackLifecycle.linkedTasks(
                            feedback,
                            chain,
                            snap.tasks()
                        );

        List<TaskResponse> tasks =
                linked.stream()

                        .map(snap::toTask)

                        .collect(Collectors.toList());

        List<ReplyResponse> replyList =
                replies
                    .findByFeedbackIdOrderByCreatedAtAscIdAsc(
                            feedback.getId()
                    )

                    .stream()

                    .map(this::toReply)

                    .collect(Collectors.toList());

        List<VersionSummary> versions =
                chain.stream()

                        .map(item ->
                                new VersionSummary(
                                    item.getId(),
                                    item.getVersionNumber(),
                                    item.getStatus(),
                                    item.getText(),
                                    item.getGivenBy(),
                                    item.getReceivedOn(),
                                    item.getCreatedAt()
                                )
                        )

                        .toList();

        return new FeedbackDetailResponse(
                snap.toFeedback(feedback),
                tasks,
                replyList,
                versions
        );
    }

    // ==========================================
    // VERSION HISTORY
    // ==========================================

    private List<Feedback> versionChain(
            Feedback feedback
    ) {

        return FeedbackLifecycle.versionChain(
                feedback,

                id -> feedbackRepo
                        .findFirstByPreviousFeedbackId(id)
                        .orElse(null)
        );
    }

    // ==========================================
    // REPLY MAPPING
    // ==========================================

    private ReplyResponse toReply(
            FeedbackReply reply
    ) {

        return new ReplyResponse(
                reply.getId(),
                reply.getAuthorName(),
                reply.getText(),
                reply.getCreatedAt()
        );
    }

    // ==========================================
    // TEXT VALIDATION
    // ==========================================

    private String requireText(String value) {

        String text =
                Text.clean(value);

        if (text == null || text.isBlank()) {

            throw new BadRequestException(
                    "Feedback or reply text is required."
            );
        }

        if (text.length() > 5000) {

            throw new BadRequestException(
                    "Text cannot exceed 5000 characters."
            );
        }

        return text;
    }
}
