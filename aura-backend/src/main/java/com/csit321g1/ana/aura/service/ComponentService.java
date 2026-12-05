package com.csit321g1.ana.aura.service;

import com.csit321g1.ana.aura.dto.ComponentDtos.ComponentRequest;
import com.csit321g1.ana.aura.dto.ComponentDtos.ComponentResponse;
import com.csit321g1.ana.aura.dto.ComponentDtos.StatusChangeRequest;

import com.csit321g1.ana.aura.exception.BadRequestException;

import com.csit321g1.ana.aura.model.ComponentType;
import com.csit321g1.ana.aura.model.HistoryType;
import com.csit321g1.ana.aura.model.ProjectComponent;
import com.csit321g1.ana.aura.model.ProjectMember;
import com.csit321g1.ana.aura.model.Submission;
import com.csit321g1.ana.aura.model.WorkStatus;

import com.csit321g1.ana.aura.repository.ProjectComponentRepository;
import com.csit321g1.ana.aura.repository.SubmissionRepository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;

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
public class ComponentService {

    private final ProjectComponentRepository components;
    private final SubmissionRepository submissions;
    private final AccessService access;
    private final SnapshotService snapshots;
    private final HistoryService history;
    private final NotificationService notifications;
    private final SectionLockService sectionLocks;
    private final FeedbackService feedbackService;

    @PersistenceContext
    private EntityManager entityManager;

    public ComponentService(
            ProjectComponentRepository components,
            SubmissionRepository submissions,
            AccessService access,
            SnapshotService snapshots,
            HistoryService history,
            NotificationService notifications,
            SectionLockService sectionLocks,
            FeedbackService feedbackService
    ) {
        this.components = components;
        this.submissions = submissions;
        this.access = access;
        this.snapshots = snapshots;
        this.history = history;
        this.notifications = notifications;
        this.sectionLocks = sectionLocks;
        this.feedbackService = feedbackService;
    }

    // ==========================================
    // CREATE COMPONENT
    // ==========================================

    public ComponentResponse create(
            Long userId,
            Long projectId,
            ComponentRequest req
    ) {

        AccessService.ProjectAccess ctx =
                access.requireStudent(projectId, userId);

        SubmissionLifecycle.requireInitialStatus(
                req.status()
        );

        ProjectMember owner;

        if (ctx.isOwner()) {

            owner = access.registeredAssignee(
                    projectId,
                    req.ownerId()
            );

        } else {

            if (req.ownerId() == null) {

                owner = ctx.member();

            } else {

                owner = access.requireTaskAssignment(
                        ctx,
                        req.ownerId()
                );
            }
        }

        ProjectComponent c = new ProjectComponent();

        c.setProject(ctx.project());

        c.setName(Text.clean(req.name()));

        c.setDescription(
                Text.clean(req.description())
        );

        c.setType(
                req.type() == null
                        ? ComponentType.OTHER
                        : req.type()
        );

        c.setDueDate(req.dueDate());

        c.setOwner_id(owner);

        // New sections always start as Pending.
        c.setStatus(WorkStatus.PENDING);

        // Legacy column retained.
        // Actual progress is calculated from tasks.
        c.setProgress(0);

        c = components.save(c);

        history.entry(
                ctx.project(),
                ctx.user(),
                HistoryType.COMPONENT,
                "Added component \""
                        + c.getName()
                        + "\" (due "
                        + c.getDueDate()
                        + ")"
        )
        .component(c)
        .save();

        return snapshots.load(ctx.project())
                .toComponent(c);
    }

    // ==========================================
    // LIST AND FILTER COMPONENTS
    // ==========================================

    @Transactional(readOnly = true)
    public List<ComponentResponse> list(
            Long userId,
            Long projectId,
            String status,
            LocalDate dueFrom,
            LocalDate dueTo,
            Long ownerId,
            String q
    ) {

        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

        WorkStatus wanted =
                Filters.parseEnum(
                        WorkStatus.class,
                        "status",
                        status
                );

        Filters.checkRange(dueFrom, dueTo);

        ProjectSnapshot snap =
                snapshots.load(ctx.project());

        return snap.components()
                .stream()
                .filter(c ->
                        wanted == null
                        || c.getStatus() == wanted
                )
                .filter(c ->
                        Filters.inRange(
                                c.getDueDate(),
                                dueFrom,
                                dueTo
                        )
                )
                .filter(c ->
                        ownerId == null
                        || (
                                c.getOwner_id() != null
                                && ownerId.equals(
                                        c.getOwner_id().getId()
                                )
                        )
                )
                .filter(c ->
                        Filters.matches(
                                q,
                                c.getName(),
                                c.getDescription()
                        )
                )
                .sorted(
                        Comparator.comparing(
                                ProjectComponent::getDueDate,
                                Comparator.nullsLast(
                                        Comparator.naturalOrder()
                                )
                        )
                        .thenComparing(
                                ProjectComponent::getId
                        )
                )
                .map(snap::toComponent)
                .collect(Collectors.toList());
    }

    // ==========================================
    // GET COMPONENT
    // ==========================================

    @Transactional(readOnly = true)
    public ComponentResponse get(
            Long userId,
            Long projectId,
            Long componentId
    ) {

        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

        ProjectComponent c =
                access.component(
                        projectId,
                        componentId
                );

        return snapshots.load(ctx.project())
                .toComponent(c);
    }

    // ==========================================
    // UPDATE COMPONENT METADATA
    // ==========================================

    public ComponentResponse update(
            Long userId,
            Long projectId,
            Long componentId,
            ComponentRequest req
    ) {

        AccessService.ProjectAccess ctx =
                access.requireStudent(projectId, userId);

        ProjectComponent c =
                sectionLocks.lockActiveSection(
                        projectId,
                        componentId
                );

        // Metadata updates cannot bypass
        // the submission and review workflow.
        if (req.status() != null
                && req.status() != c.getStatus()) {

            throw new BadRequestException(
                    "Use the submission or review "
                    + "workflow to change section status."
            );
        }

        ProjectMember currentOwner =
                c.getOwner_id();

        Long currentOwnerId =
                currentOwner == null
                        ? null
                        : currentOwner.getId();

        ProjectMember newOwner =
                currentOwner;

        if (!Objects.equals(
                currentOwnerId,
                req.ownerId()
        )) {

            access.requireOwner(ctx);

            newOwner = access.registeredAssignee(
                    projectId,
                    req.ownerId()
            );
        }

        ComponentType newType =
                req.type() == null
                        ? c.getType()
                        : req.type();

        List<String> changes =
                new ArrayList<>();

        Text.diff(
                changes,
                "name",
                c.getName(),
                Text.clean(req.name())
        );

        Text.diff(
                changes,
                "type",
                c.getType().getLabel(),
                newType.getLabel()
        );

        Text.diff(
                changes,
                "due date",
                c.getDueDate(),
                req.dueDate()
        );

        Text.diff(
                changes,
                "owner",
                currentOwner == null
                        ? null
                        : currentOwner.getName(),
                newOwner == null
                        ? null
                        : newOwner.getName()
        );

        Text.diffQuiet(
                changes,
                "description",
                c.getDescription(),
                Text.clean(req.description())
        );

        c.setName(Text.clean(req.name()));

        c.setDescription(
                Text.clean(req.description())
        );

        c.setType(newType);

        c.setDueDate(req.dueDate());

        c.setOwner_id(newOwner);

        // Status and progress are not changed
        // through metadata updates.

        components.save(c);

        if (!changes.isEmpty()) {

            history.entry(
                    ctx.project(),
                    ctx.user(),
                    HistoryType.COMPONENT,
                    "Updated component \""
                            + c.getName()
                            + "\" ("
                            + String.join("; ", changes)
                            + ")"
            )
            .component(c)
            .save();
        }

        return snapshots.load(ctx.project())
                .toComponent(c);
    }

    // ==========================================
    // REVIEW SUBMISSION AND CHANGE STATUS
    // ==========================================

    public ComponentResponse changeStatus(
            Long userId,
            Long projectId,
            Long componentId,
            StatusChangeRequest req
    ) {

        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

        ProjectComponent c =
                sectionLocks.lockActiveSection(
                        projectId,
                        componentId
                );

        WorkStatus before = c.getStatus();

        WorkStatus after = req.status();

        SubmissionLifecycle.requireReviewTransition(
                before,
                after
        );

        ProjectSnapshot snap =
                snapshots.load(ctx.project());



        // ======================================
        // VERIFY REVIEW AUTHORITY
        // ======================================

        boolean projectHasAdviser =
                snap.activeMembers()
                        .stream()
                        .anyMatch(member ->
                                SubmissionLifecycle.isAdviser(
                                        member.getUser()
                                )
                        );

        String reviewSource =
                SubmissionLifecycle.requireReviewAuthority(
                        ctx,
                        projectHasAdviser
                );



        // ======================================
        // REQUIRE ACTUAL SUBMISSION RECORD
        // ======================================

        List<Submission> versions =
                submissions.findVersionHistoryForUpdate(
                        componentId
                );

        if (versions.isEmpty()) {

            throw new BadRequestException(
                    "No submission record exists for "
                    + "this section. Submit project "
                    + "work before recording a review."
            );
        }

        Submission latest = versions.get(0);

        entityManager.refresh(
                latest,
                LockModeType.PESSIMISTIC_WRITE
        );

        // ======================================
        // VERIFY EXPECTED SUBMISSION ID
        // ======================================

        Long expectedSubmissionId =
                req.expectedSubmissionId();

        if (expectedSubmissionId == null
                || expectedSubmissionId <= 0) {

            throw new BadRequestException(
                    "A valid expected submission ID is required."
            );
        }

        if (!Objects.equals(
                expectedSubmissionId,
                latest.getId()
        )) {

            throw new BadRequestException(
                    "This submission is no longer current. "
                    + "Refresh the workspace and review "
                    + "the latest submission before "
                    + "recording a decision."
            );
        }

        if (latest.getStatus() != before) {

            throw new BadRequestException(
                    "The section status does not match "
                    + "its latest submission. "
                    + "Reconcile the existing workflow "
                    + "before recording another decision."
            );
        }



        // ======================================
        // VALIDATE REVIEW NOTES
        // ======================================

        String note = Text.clean(req.note());

        if (note != null && note.length() > 1000) {

            throw new BadRequestException(
                    "Review notes cannot exceed "
                    + "1000 characters."
            );
        }

        boolean externalReview =
                SubmissionLifecycle.EXTERNAL_ADVISER
                        .equals(reviewSource);

        // ======================================
        // VALIDATE REVIEWER IDENTITY
        // ======================================

        String reviewerName;

        if (externalReview) {

            reviewerName = Text.clean(
                    req.reviewerName()
            );

            if (reviewerName == null
                    || reviewerName.isBlank()) {

                throw new BadRequestException(
                        "Enter the external adviser name."
                );
            }

            if (reviewerName.length() > 150) {

                throw new BadRequestException(
                        "Reviewer name cannot exceed "
                        + "150 characters."
                );
            }

        } else {

            // Registered adviser identity is always
            // obtained from the authenticated account.
            // Client-provided names cannot override it.
            reviewerName = ctx.user().getFullName();
        }

        // External decisions must be documented.
        if (externalReview
                && (note == null || note.isBlank())) {

            throw new BadRequestException(
                    "Provide a note documenting "
                    + "the external adviser decision."
            );
        }

        if (after == WorkStatus.FOR_REVISION
                && (note == null || note.isBlank())) {

            throw new BadRequestException(
                    "Provide revision instructions "
                    + "before requesting revisions."
            );
        }

        if (after != WorkStatus.UNDER_REVIEW
                && after != WorkStatus.FOR_REVISION
                && after != WorkStatus.APPROVED) {

            throw new BadRequestException(
                    "Select a valid review decision."
            );
        }

        // Valid repeated decisions do not mutate
        // submissions, feedback or workflow history.
        if (before == after) {

            return snap.toComponent(c);
        }

        SubmissionLifecycle.requireCompletedTasks(
                after,
                sectionLocks.countUnfinishedTasks(c)
        );

        // ======================================
        // PERSIST SUBMISSION REVIEW
        // ======================================

        latest.setStatus(after);

        // Authenticated account recording the
        // decision, not necessarily its originator.
        latest.setReviewedBy(ctx.user());

        latest.setReviewSource(reviewSource);

        latest.setReviewerName(reviewerName);

        latest.setReviewNotes(note);

        latest.setReviewedAt(Instant.now());

        submissions.save(latest);

        // ======================================
        // SYNCHRONIZE SECTION STATUS
        // ======================================

        c.setStatus(after);

        // Never overwrite legacy progress.
        components.save(c);

        // ======================================
        // RECORD REVISION INSTRUCTIONS
        // ======================================

        // Review instructions become actionable
        // feedback in the existing Feedback Journal.
        //
        // The section lock and review transaction
        // remain active during feedback creation.

        if (after == WorkStatus.FOR_REVISION) {

            feedbackService.createFromSubmissionReview(
                    ctx,
                    latest
            );
        }

        // ======================================
        // RECORD WORKFLOW HISTORY
        // ======================================

        String sourceLabel =
                externalReview
                        ? "External adviser decision recorded by "
                        : "Registered adviser decision by ";

        String reviewerAttribution =
                externalReview
                        ? ". External reviewer: " + reviewerName
                        : "";

        history.entry(
                ctx.project(),
                ctx.user(),
                HistoryType.STATUS_CHANGE,
                "\""
                        + c.getName()
                        + "\" changed from "
                        + before.getLabel()
                        + " to "
                        + after.getLabel()
                        + " (submission version "
                        + latest.getVersion_number()
                        + "). "
                        + sourceLabel
                        + ctx.user().getFullName()
                        + reviewerAttribution
                        + (
                                note == null
                                        ? ""
                                        : ". Note: " + note
                        )
        )
        .component(c)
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
                "STATUS_CHANGED",
                "\""
                        + c.getName()
                        + "\" is now "
                        + after.getLabel(),
                "SECTION",
                c.getId()
        );

        return snapshots.load(ctx.project())
                .toComponent(c);
    }

    // ==========================================
    // ARCHIVE COMPONENT
    // ==========================================

    public void delete(
            Long userId,
            Long projectId,
            Long componentId
    ) {

        AccessService.ProjectAccess ctx =
                access.requireStudent(projectId, userId);

        access.requireOwner(ctx);

        ProjectComponent c =
                sectionLocks.lockActiveSection(
                        projectId,
                        componentId
                );

        // Preserve all feedback, tasks,
        // submissions and historical records.
        c.setArchived(true);

        components.save(c);

        history.entry(
                ctx.project(),
                ctx.user(),
                HistoryType.COMPONENT,
                "Removed (archived) component \""
                        + c.getName()
                        + "\""
        )
        .component(c)
        .save();
    }
}
