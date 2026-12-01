
package com.csit321g1.ana.aura.service;

import com.csit321g1.ana.aura.dto.ComponentDtos.ComponentRequest;
import com.csit321g1.ana.aura.dto.ComponentDtos.ComponentResponse;
import com.csit321g1.ana.aura.dto.ComponentDtos.StatusChangeRequest;

import com.csit321g1.ana.aura.exception.BadRequestException;
import com.csit321g1.ana.aura.exception.ForbiddenException;

import com.csit321g1.ana.aura.model.ComponentType;
import com.csit321g1.ana.aura.model.HistoryType;
import com.csit321g1.ana.aura.model.ProjectComponent;
import com.csit321g1.ana.aura.model.ProjectMember;
import com.csit321g1.ana.aura.model.WorkStatus;

import com.csit321g1.ana.aura.repository.ProjectComponentRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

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
    private final AccessService access;
    private final SnapshotService snapshots;
    private final HistoryService history;
    private final NotificationService notifications;

    public ComponentService(
            ProjectComponentRepository components,
            AccessService access,
            SnapshotService snapshots,
            HistoryService history,
            NotificationService notifications
    ) {

        this.components = components;
        this.access = access;
        this.snapshots = snapshots;
        this.history = history;
        this.notifications = notifications;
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
                access.require(projectId, userId);

        ProjectMember owner;

        if (ctx.isOwner()) {

            owner = access.registeredAssignee(
                    projectId,
                    req.ownerId()
            );

        } else {

            // Ordinary members can create sections
            // assigned to themselves.
            if (req.ownerId() == null) {

                owner = ctx.member();

            } else {

                owner = access.requireTaskAssignment(
                        ctx,
                        req.ownerId()
                );
            }
        }

        WorkStatus status = req.status() == null
                ? WorkStatus.PENDING
                : req.status();

        validateReviewDecision(
                ctx,
                WorkStatus.PENDING,
                status
        );

        ProjectComponent c = new ProjectComponent();

        c.setProject(ctx.project());

        c.setName(
                Text.clean(req.name())
        );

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

        c.setStatus(status);

        // The legacy database column is retained.
        // Client-supplied progress is ignored.
        // All API progress values are calculated
        // dynamically through ProjectSnapshot.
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

        Filters.checkRange(
                dueFrom,
                dueTo
        );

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
    // UPDATE COMPONENT DETAILS
    // ==========================================

    public ComponentResponse update(
            Long userId,
            Long projectId,
            Long componentId,
            ComponentRequest req
    ) {

        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

        ProjectComponent c =
                access.component(
                        projectId,
                        componentId
                );

        ProjectMember currentOwner =
                c.getOwner_id();

        Long currentOwnerId =
                currentOwner == null
                        ? null
                        : currentOwner.getId();

        ProjectMember newOwner =
                currentOwner;

        // Preserve existing ownership unless
        // a different assignment is requested.
        if (!Objects.equals(
                currentOwnerId,
                req.ownerId()
        )) {

            // Only the project owner can change
            // section ownership.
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

        // ======================================
        // TRACK METADATA CHANGES
        // ======================================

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

        // ======================================
        // APPLY METADATA CHANGES
        // ======================================

        c.setName(
                Text.clean(req.name())
        );

        c.setDescription(
                Text.clean(req.description())
        );

        c.setType(newType);

        c.setDueDate(req.dueDate());

        c.setOwner_id(newOwner);

        // Do not modify the legacy progress column.
        // Existing values remain preserved in MySQL.
        //
        // req.progress() is intentionally ignored.
        // Actual progress comes from revision tasks.

        components.save(c);

        // ======================================
        // RECORD METADATA HISTORY
        // ======================================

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
    // CHANGE COMPONENT STATUS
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
                access.component(
                        projectId,
                        componentId
                );

        WorkStatus before =
                c.getStatus();

        WorkStatus after =
                req.status();

        validateReviewDecision(
                ctx,
                before,
                after
        );

        if (before != after) {

            ProjectSnapshot snap =
                    snapshots.load(ctx.project());

            validateTaskCompletion(
                    snap,
                    c,
                    after
            );

            c.setStatus(after);

            // Workflow changes must not overwrite
            // the legacy manual progress value.
            //
            // ProjectSnapshot calculates progress
            // from actual task completion.

            components.save(c);

            String note =
                    Text.clean(req.note());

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

            notifications.notifyProject(
                    ctx.project(),
                    ctx.user(),
                    "STATUS_CHANGED",
                    "\""
                            + c.getName()
                            + "\" is now "
                            + after.getLabel()
            );
        }

        return snapshots.load(ctx.project())
                .toComponent(c);
    }

    // ==========================================
    // VALIDATE TASK COMPLETION
    // ==========================================

    private void validateTaskCompletion(
            ProjectSnapshot snap,
            ProjectComponent component,
            WorkStatus requestedStatus
    ) {

        boolean requiresCompletedTasks =
                requestedStatus == WorkStatus.RESUBMITTED
                || requestedStatus == WorkStatus.APPROVED;

        if (!requiresCompletedTasks) {
            return;
        }

        int unfinished =
                snap.componentOpenTaskCount(
                        component.getId()
                );

        if (unfinished > 0) {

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
                            + (
                                    unfinished == 1
                                            ? "task"
                                            : "tasks"
                            )
                            + ". Complete all active tasks first."
            );
        }
    }

    // ==========================================
    // VALIDATE REVIEW DECISIONS
    // ==========================================

    private void validateReviewDecision(
            AccessService.ProjectAccess ctx,
            WorkStatus before,
            WorkStatus after
    ) {

        if (before == after) {
            return;
        }

        boolean decision =
                after == WorkStatus.UNDER_REVIEW
                || after == WorkStatus.FOR_REVISION
                || after == WorkStatus.APPROVED;

        if (!decision) {
            return;
        }

        boolean isAdviser =
                "adviser".equalsIgnoreCase(
                        ctx.user().getRole()
                );

        boolean projectHasAdviser =
                snapshots.load(ctx.project())
                        .activeMembers()
                        .stream()
                        .anyMatch(m ->
                                m.getUser() != null
                                && "adviser".equalsIgnoreCase(
                                        m.getUser().getRole()
                                )
                        );

        // Preserve the existing adviser workflow.
        // Full adviser authorization and review
        // transitions will be handled in FIX-007.
        if (projectHasAdviser && !isAdviser) {

            throw new ForbiddenException(
                    "Only the adviser can set this status."
            );
        }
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
                access.requireOwner(
                        projectId,
                        userId
                );

        ProjectComponent c =
                access.component(
                        projectId,
                        componentId
                );

        // Preserve all existing feedback,
        // tasks, submissions and history.
        //
        // Archived sections are automatically
        // excluded from project progress.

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
