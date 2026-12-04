
package com.csit321g1.ana.aura.service;

import com.csit321g1.ana.aura.dto.ProjectDtos.MemberRequest;
import com.csit321g1.ana.aura.dto.ProjectDtos.MemberResponse;
import com.csit321g1.ana.aura.exception.BadRequestException;
import com.csit321g1.ana.aura.exception.ForbiddenException;
import com.csit321g1.ana.aura.model.HistoryType;
import com.csit321g1.ana.aura.model.ProjectComponent;
import com.csit321g1.ana.aura.model.ProjectMember;
import com.csit321g1.ana.aura.model.RevisionTask;
import com.csit321g1.ana.aura.model.TaskStatus;
import com.csit321g1.ana.aura.model.User;
import com.csit321g1.ana.aura.repository.ProjectMemberRepository;
import com.csit321g1.ana.aura.repository.UserRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.stream.Collectors;

@Service
@Transactional
public class MemberService {

    private final ProjectMemberRepository members;
    private final UserRepository users;
    private final AccessService access;
    private final SnapshotService snapshots;
    private final HistoryService history;
    private final NotificationService notifications;

    public MemberService(
            ProjectMemberRepository members,
            UserRepository users,
            AccessService access,
            SnapshotService snapshots,
            HistoryService history,
            NotificationService notifications
    ) {
        this.members = members;
        this.users = users;
        this.access = access;
        this.snapshots = snapshots;
        this.history = history;
        this.notifications = notifications;
    }

    // ==========================================
    // LIST PROJECT MEMBERS
    // ==========================================

    @Transactional(readOnly = true)
    public List<MemberResponse> list(
            Long userId,
            Long projectId
    ) {
        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

        ProjectSnapshot snap =
                snapshots.load(ctx.project());

        return snap.activeMembers()
                .stream()
                .map(snap::toMember)
                .collect(Collectors.toList());
    }

    // ==========================================
    // ADD REGISTERED MEMBER
    // ==========================================

    public MemberResponse add(
            Long userId,
            Long projectId,
            MemberRequest req
    ) {
        AccessService.ProjectAccess ctx =
                access.requireOwner(projectId, userId);

        User linked =
                requireRegisteredAccount(req.email());

        if (ctx.project().getOwner() != null
                && Objects.equals(
                    ctx.project().getOwner().getId(),
                    linked.getId()
                )) {

            throw new BadRequestException(
                    "The project owner is already "
                    + "a member of this project."
            );
        }

        if (members
                .existsByProjectIdAndUserIdAndActiveTrue(
                    projectId,
                    linked.getId()
                )) {

            throw new BadRequestException(
                    linked.getFullName()
                    + " is already a member of this project."
            );
        }

        List<ProjectMember> legacyMatches =
                members
                    .findByProjectIdAndEmailIgnoreCaseAndUserIsNullAndActiveTrueOrderByIdAsc(
                        projectId,
                        linked.getEmail()
                    );

        if (!legacyMatches.isEmpty()) {

            throw new BadRequestException(
                    "An existing unlinked membership "
                    + "uses this email. Link that "
                    + "membership instead of adding "
                    + "a duplicate."
            );
        }

        ProjectMember previous =
                members
                    .findFirstByProjectIdAndUserIdAndActiveFalseOrderByIdDesc(
                        projectId,
                        linked.getId()
                    )
                    .orElse(null);

        // Reactivate the original membership.
        if (previous != null) {

            String role = AcademicRole.forUpdate(
                    req.role(),
                    previous.getRole()
            );

            previous.setActive(true);

            applyAccountIdentity(previous, linked);

            previous.setRole(role);

            if (req.responsibilities() != null) {
                previous.setResponsibilities(
                        normalizeResponsibilities(
                            req.responsibilities()
                        )
                );
            }

            ProjectMember restored =
                    members.save(previous);

            history.entry(
                    ctx.project(),
                    ctx.user(),
                    HistoryType.MEMBER,
                    "Reactivated group member "
                        + linked.getFullName()
            ).save();

            notifications.notifyProject(
                    ctx.project(),
                    ctx.user(),
                    "MEMBER_REACTIVATED",
                    linked.getFullName()
                            + " rejoined the project."
            );

            return snapshots.load(ctx.project())
                    .toMember(restored);
        }

        // Create a new registered membership.
        ProjectMember member =
                new ProjectMember();

        member.setProject(ctx.project());

        applyAccountIdentity(member, linked);

        member.setRole(
                AcademicRole.forCreation(req.role())
        );

        member.setResponsibilities(
                normalizeResponsibilities(
                        req.responsibilities()
                )
        );

        member.setActive(true);

        member = members.save(member);

        history.entry(
                ctx.project(),
                ctx.user(),
                HistoryType.MEMBER,
                "Added group member "
                    + linked.getFullName()
        ).save();

        notifications.notifyProject(
                ctx.project(),
                ctx.user(),
                "MEMBER_ADDED",
                linked.getFullName()
                        + " joined the project."
        );

return snapshots.load(ctx.project())
                .toMember(member);
    }

    // ==========================================
    // UPDATE PROJECT MEMBER
    // ==========================================

    public MemberResponse update(
            Long userId,
            Long projectId,
            Long memberId,
            MemberRequest req
    ) {
        AccessService.ProjectAccess ctx =
                access.requireOwner(projectId, userId);

        ProjectMember member =
                access.member(projectId, memberId);

        String updatedRole =
                AcademicRole.forUpdate(
                    req.role(),
                    member.getRole()
                );

        boolean detailsChanged = false;
        boolean accountLinked = false;

        // Registered membership.
        if (member.getUser() != null) {

            User linked = member.getUser();

            if (req.email() != null) {

                String requestedEmail =
                        normalizeEmail(req.email());

                String accountEmail =
                        normalizeEmail(linked.getEmail());

                if (!Objects.equals(
                        requestedEmail,
                        accountEmail
                )) {

                    throw new BadRequestException(
                            "A registered membership "
                            + "cannot be transferred "
                            + "to another account."
                    );
                }
            }

            if (!Objects.equals(
                    member.getName(),
                    linked.getFullName()
            ) || !Objects.equals(
                    member.getEmail(),
                    linked.getEmail()
            )) {

                applyAccountIdentity(member, linked);

                detailsChanged = true;
            }

        } else {

            // Link legacy membership to an account.
            if (req.email() != null) {

                User linked =
                        requireRegisteredAccount(
                            req.email()
                        );

                if (ctx.project().getOwner() != null
                        && Objects.equals(
                            ctx.project()
                                .getOwner()
                                .getId(),
                            linked.getId()
                        )) {

                    throw new BadRequestException(
                            "The project owner already "
                            + "has a membership."
                    );
                }

                List<ProjectMember> existing =
                        members
                            .findByProjectIdAndUserIdOrderByIdAsc(
                                projectId,
                                linked.getId()
                            );

                if (!existing.isEmpty()) {

                    throw new BadRequestException(
                            "This account already has "
                            + "a membership record in "
                            + "this project. Existing "
                            + "memberships must be "
                            + "resolved before linking."
                    );
                }

                String previousName =
                        member.getName();

                applyAccountIdentity(member, linked);

                accountLinked = true;
                detailsChanged = true;

                history.entry(
                        ctx.project(),
                        ctx.user(),
                        HistoryType.MEMBER,
                        "Linked legacy member "
                            + previousName
                            + " to registered account "
                            + linked.getFullName()
                ).save();

            } else {

                String name = Text.clean(req.name());

                if (name != null
                        && !Objects.equals(
                            name,
                            member.getName()
                        )) {

                    member.setName(name);
                    detailsChanged = true;
                }
            }
        }

        // Update descriptive academic role.
        if (!Objects.equals(
                updatedRole,
                member.getRole()
        )) {

            String previousRole =
                    member.getRole();

            member.setRole(updatedRole);

            detailsChanged = true;

            history.entry(
                    ctx.project(),
                    ctx.user(),
                    HistoryType.MEMBER,
                    "Changed academic role for "
                        + member.getName()
                        + " from "
                        + previousRole
                        + " to "
                        + updatedRole
            ).save();
        }

        // Update persisted responsibilities.
        if (req.responsibilities() != null) {

            String responsibilities =
                    normalizeResponsibilities(
                        req.responsibilities()
                    );

            if (!Objects.equals(
                    responsibilities,
                    member.getResponsibilities()
            )) {

                member.setResponsibilities(
                        responsibilities
                );

                detailsChanged = true;

                history.entry(
                        ctx.project(),
                        ctx.user(),
                        HistoryType.MEMBER,
                        "Updated responsibilities for "
                            + member.getName()
                ).save();
            }
        }

        member = members.save(member);

        if (detailsChanged && !accountLinked) {

            history.entry(
                    ctx.project(),
                    ctx.user(),
                    HistoryType.MEMBER,
                    "Updated group member "
                        + member.getName()
            ).save();
        }

        if (detailsChanged) {
            notifications.notifyProject(
                    ctx.project(),
                    ctx.user(),
                    accountLinked
                            ? "MEMBER_ADDED"
                            : "MEMBER_UPDATED",
                    "Membership details updated for "
                            + member.getName()
            );
        }

return snapshots.load(ctx.project())
                .toMember(member);
    }

    // ==========================================
    // REMOVE PROJECT MEMBER
    // ==========================================

    public void remove(
            Long userId,
            Long projectId,
            Long memberId
    ) {
        AccessService.ProjectAccess ctx =
                access.requireOwner(projectId, userId);

        ProjectMember member =
                access.member(projectId, memberId);

        // Never remove the actual project owner.
        if (access.isProjectOwner(
                ctx.project(),
                member
        )) {

            throw new ForbiddenException(
                    "The project owner cannot be removed "
                    + "from their own project."
            );
        }

        ProjectSnapshot snap =
                snapshots.load(ctx.project());

        // Protect unfinished task assignments.
        List<RevisionTask> openTasks =
                snap.tasks()
                    .stream()
                    .filter(task ->
                        task.getAssignee_id() != null
                        && Objects.equals(
                            task.getAssignee_id().getId(),
                            member.getId()
                        )
                    )
                    .filter(task ->
                        task.getStatus() != TaskStatus.DONE
                    )
                    .collect(Collectors.toList());

        // Protect active component ownership.
        List<ProjectComponent> ownedComponents =
                snap.components()
                    .stream()
                    .filter(component ->
                        component.getOwner_id() != null
                        && Objects.equals(
                            component.getOwner_id().getId(),
                            member.getId()
                        )
                    )
                    .collect(Collectors.toList());

        if (!openTasks.isEmpty()
                || !ownedComponents.isEmpty()) {

            StringBuilder message =
                    new StringBuilder();

            message.append(member.getName())
                    .append(" cannot be removed yet.");

            if (!openTasks.isEmpty()) {

                message.append(" They have ")
                        .append(openTasks.size())
                        .append(" unfinished task(s).");
            }

            if (!ownedComponents.isEmpty()) {

                message.append(" They own ")
                        .append(ownedComponents.size())
                        .append(" active project section(s).");
            }

            message.append(
                    " Reassign these responsibilities first."
            );

            throw new BadRequestException(
                    message.toString()
            );
        }

        long accountMembers =
                members
                    .countByProjectIdAndActiveTrueAndUserIsNotNull(
                        projectId
                    );

        if (member.getUser() != null
                && accountMembers <= 1) {

            throw new BadRequestException(
                    "The last member with an account "
                    + "cannot be removed."
            );
        }

        // Preserve historical relationships.
        member.setActive(false);

        members.save(member);

        notifications.notifyProject(
                ctx.project(),
                ctx.user(),
                "MEMBER_REMOVED",
                member.getName()
                        + " was removed from the project."
        );

        history.entry(
                ctx.project(),
                ctx.user(),
                HistoryType.MEMBER,
                "Removed group member "
                    + member.getName()
        ).save();
    }

    // ==========================================
    // REGISTERED ACCOUNT VALIDATION
    // ==========================================

    private User requireRegisteredAccount(
            String value
    ) {
        String email = normalizeEmail(value);

        if (email == null) {

            throw new BadRequestException(
                    "Enter the email address of a "
                    + "registered AURA account."
            );
        }

        User account = users.findByEmailIgnoreCase(email)
                .orElseThrow(() ->
                    new BadRequestException(
                        "No registered AURA account "
                        + "was found with this email. "
                        + "Ask your groupmate to "
                        + "register first."
                    )
                );

        if ("adviser".equalsIgnoreCase(account.getRole())) {

            throw new BadRequestException(
                    "Instructors must be invited through "
                    + "the instructor invitation system."
            );
        }

        if (!"student".equalsIgnoreCase(account.getRole())) {

            throw new BadRequestException(
                    "Only registered student accounts "
                    + "can be added as team members."
            );
        }

        return account;
    }

    // ==========================================
    // APPLY ACCOUNT IDENTITY
    // ==========================================

    private void applyAccountIdentity(
            ProjectMember member,
            User account
    ) {
        member.setUser(account);
        member.setName(account.getFullName());
        member.setEmail(account.getEmail());
    }

    // ==========================================
    // RESPONSIBILITY NORMALIZATION
    // ==========================================

    private String normalizeResponsibilities(
            String value
    ) {
        if (value == null) {
            return null;
        }

        if (value.length() > 2000) {

            throw new BadRequestException(
                    "Responsibilities must not exceed "
                    + "2000 characters."
            );
        }

        String normalized = value.lines()
                .map(String::strip)
                .filter(line -> !line.isBlank())
                .distinct()
                .collect(Collectors.joining("\n"));

        return normalized.isBlank()
                ? null
                : normalized;
    }

    // ==========================================
    // EMAIL NORMALIZATION
    // ==========================================

    private String normalizeEmail(String value) {

        String email = Text.clean(value);

        return email == null
                ? null
                : email.toLowerCase(Locale.ROOT);
    }
}
