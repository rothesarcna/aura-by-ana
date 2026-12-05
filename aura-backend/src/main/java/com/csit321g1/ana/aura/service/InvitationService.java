package com.csit321g1.ana.aura.service;

import com.csit321g1.ana.aura.dto.InvitationDtos.InvitationRequest;
import com.csit321g1.ana.aura.dto.InvitationDtos.InvitationResponse;

import com.csit321g1.ana.aura.exception.BadRequestException;
import com.csit321g1.ana.aura.exception.ForbiddenException;
import com.csit321g1.ana.aura.exception.NotFoundException;

import com.csit321g1.ana.aura.model.HistoryType;
import com.csit321g1.ana.aura.model.InvitationStatus;
import com.csit321g1.ana.aura.model.ProjectInvitation;
import com.csit321g1.ana.aura.model.Project;
import com.csit321g1.ana.aura.model.ProjectMember;
import com.csit321g1.ana.aura.model.User;

import com.csit321g1.ana.aura.repository.ProjectInvitationRepository;
import com.csit321g1.ana.aura.repository.ProjectMemberRepository;
import com.csit321g1.ana.aura.repository.UserRepository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Objects;

@Service
@Transactional
public class InvitationService {

    private final ProjectInvitationRepository invitations;
    private final ProjectMemberRepository members;
    private final UserRepository users;
    private final AccessService access;
    private final HistoryService history;
    private final NotificationService notifications;
    private final EntityManager entityManager;

    public InvitationService(
            ProjectInvitationRepository invitations,
            ProjectMemberRepository members,
            UserRepository users,
            AccessService access,
            HistoryService history,
            NotificationService notifications,
            EntityManager entityManager
    ) {
        this.invitations = invitations;
        this.members = members;
        this.users = users;
        this.access = access;
        this.history = history;
        this.notifications = notifications;
        this.entityManager = entityManager;
    }

    // ==========================================
    // SEND INSTRUCTOR INVITATION
    // ==========================================

    public InvitationResponse invite(
            Long projectId,
            InvitationRequest request
    ) {

        AccessService.ProjectAccess ctx =
                access.requireOwner(projectId, null);

        if (!"student".equalsIgnoreCase(
                ctx.user().getRole()
        )) {
            throw new ForbiddenException(
                    "Only student project leaders can invite instructors."
            );
        }

        entityManager.refresh(
                ctx.project(),
                LockModeType.PESSIMISTIC_WRITE
        );

        if (ctx.project().isArchived()) {
            throw new BadRequestException("This project is no longer available.");
        }

        if (request == null
                || request.email() == null
                || request.email().isBlank()) {

            throw new BadRequestException(
                    "Instructor email is required."
            );
        }

        String email = request.email().strip();

        User recipient = users
                .findByEmailIgnoreCase(email)
                .orElseThrow(() ->
                        new BadRequestException(
                                "No registered instructor was found with this email."
                        )
                );

        requireInstructor(recipient);

        if (Objects.equals(
                ctx.user().getId(),
                recipient.getId()
        )) {
            throw new BadRequestException(
                    "You cannot invite yourself."
            );
        }

        if (members.existsByProjectIdAndUserIdAndActiveTrue(
                projectId,
                recipient.getId()
        )) {
            throw new BadRequestException(
                    "This instructor already has access to the project."
            );
        }

        ProjectInvitation invitation = invitations
                .findByProjectIdAndRecipientId(
                        projectId,
                        recipient.getId()
                )
                .map(existing -> invitations
                        .findForUpdate(existing.getId())
                        .orElseThrow(() ->
                                new NotFoundException(
                                        "Invitation not found."
                                )
                        )
                )
                .orElse(null);

        if (invitation != null) {

            entityManager.refresh(invitation, LockModeType.PESSIMISTIC_WRITE);

            if (invitation.getStatus()
                    == InvitationStatus.PENDING) {

                throw new BadRequestException(
                        "An invitation is already pending for this instructor."
                );
            }

            invitation.reopen(ctx.user());

        } else {

            invitation = new ProjectInvitation();

            invitation.setProject(ctx.project());
            invitation.setInvitedBy(ctx.user());
            invitation.setRecipient(recipient);
            invitation.setStatus(
                    InvitationStatus.PENDING
            );
        }

        invitation = invitations.save(invitation);

        history.entry(
                ctx.project(),
                ctx.user(),
                HistoryType.MEMBER,
                "Invited instructor "
                        + recipient.getFullName()
        ).save();

        return toResponse(invitation);
    }

    // ==========================================
    // LIST PROJECT INVITATIONS
    // ==========================================

    @Transactional(readOnly = true)
    public List<InvitationResponse> listProject(
            Long projectId
    ) {

        access.requireOwner(projectId, null);

        return invitations
                .findByProjectIdOrderByCreatedAtDesc(
                        projectId
                )
                .stream()
                .map(this::toResponse)
                .toList();
    }

    // ==========================================
    // LIST INCOMING INVITATIONS
    // ==========================================

    @Transactional(readOnly = true)
    public List<InvitationResponse> incoming() {

        User user = access.requireUser(null);

        requireInstructor(user);

        return invitations
                .findByRecipientIdAndStatusAndProjectArchivedFalseOrderByCreatedAtDesc(
                        user.getId(),
                        InvitationStatus.PENDING
                )
                .stream()
                .map(this::toResponse)
                .toList();
    }

    // ==========================================
    // ACCEPT INVITATION
    // ==========================================

    public InvitationResponse accept(
            Long invitationId
    ) {

        User recipient = access.requireUser(null);

        requireInstructor(recipient);

        ProjectInvitation invitation =
                requireRecipientInvitation(
                        invitationId,
                        recipient
                );

        requirePending(invitation);

        if (invitation.getProject().isArchived()) {

            throw new BadRequestException(
                    "This project is no longer available."
            );
        }

        Long projectId =
                invitation.getProject().getId();

        if (members.existsByProjectIdAndUserIdAndActiveTrue(
                projectId,
                recipient.getId()
        )) {

            throw new BadRequestException(
                    "You already have access to this project."
            );
        }

        ProjectMember member = members
                .findFirstByProjectIdAndUserIdAndActiveFalseOrderByIdDesc(
                        projectId,
                        recipient.getId()
                )
                .orElseGet(ProjectMember::new);

        member.setProject(invitation.getProject());
        member.setUser(recipient);
        member.setName(recipient.getFullName());
        member.setEmail(recipient.getEmail());

        // System-assigned descriptive role.
        // Instructor permissions must come from
        // the registered account, not this label.
        member.setRole("Instructor");

        member.setResponsibilities(
                "Review academic submissions, provide feedback, "
                        + "answer clarifications and approve project sections."
        );

        member.setActive(true);

        members.save(member);

        invitation.respond(
                InvitationStatus.ACCEPTED
        );

        invitations.save(invitation);

        history.entry(
                invitation.getProject(),
                recipient,
                HistoryType.MEMBER,
                recipient.getFullName()
                        + " accepted the instructor invitation."
        ).save();

        notifications.notifyProject(
                invitation.getProject(),
                recipient,
                "MEMBER_ADDED",
                recipient.getFullName()
                        + " joined as the project instructor."
        );

        return toResponse(invitation);
    }

    // ==========================================
    // DECLINE INVITATION
    // ==========================================

    public InvitationResponse decline(
            Long invitationId
    ) {

        User recipient = access.requireUser(null);

        requireInstructor(recipient);

        ProjectInvitation invitation =
                requireRecipientInvitation(
                        invitationId,
                        recipient
                );

        requirePending(invitation);

        if (invitation.getProject().isArchived()) {
            throw new BadRequestException("This project is no longer available.");
        }

        invitation.respond(
                InvitationStatus.DECLINED
        );

        invitations.save(invitation);

        history.entry(
                invitation.getProject(),
                recipient,
                HistoryType.MEMBER,
                recipient.getFullName()
                        + " declined the instructor invitation."
        ).save();

        return toResponse(invitation);
    }

    // ==========================================
    // CANCEL INVITATION
    // ==========================================

    public InvitationResponse cancel(
            Long invitationId
    ) {

        User user = access.requireUser(null);

        ProjectInvitation invitation =
                requireInvitation(invitationId);

        AccessService.ProjectAccess ctx =
                access.requireOwner(
                        invitation.getProject().getId(),
                        user.getId()
                );

        requirePending(invitation);

        invitation.respond(
                InvitationStatus.CANCELLED
        );

        invitations.save(invitation);

        history.entry(
                ctx.project(),
                ctx.user(),
                HistoryType.MEMBER,
                "Cancelled instructor invitation for "
                        + invitation.getRecipient().getFullName()
        ).save();

        return toResponse(invitation);
    }

    // ==========================================
    // FIND AND LOCK INVITATION
    // ==========================================

    private ProjectInvitation requireInvitation(
            Long invitationId
    ) {

        if (invitationId == null) {

            throw new BadRequestException(
                    "Invitation ID is required."
            );
        }

        ProjectInvitation invitation = invitations.findById(invitationId)
                .orElseThrow(() -> new NotFoundException("Invitation not found."));

        Project project = invitation.getProject();
        entityManager.refresh(project, LockModeType.PESSIMISTIC_WRITE);
        entityManager.refresh(invitation, LockModeType.PESSIMISTIC_WRITE);

        return invitation;
    }

    // ==========================================
    // VERIFY RECIPIENT OWNERSHIP
    // ==========================================

    private ProjectInvitation requireRecipientInvitation(
            Long invitationId,
            User recipient
    ) {

        ProjectInvitation invitation =
                requireInvitation(invitationId);

        if (!Objects.equals(
                invitation.getRecipient().getId(),
                recipient.getId()
        )) {

            throw new NotFoundException(
                    "Invitation not found."
            );
        }

        return invitation;
    }

    // ==========================================
    // VERIFY REGISTERED INSTRUCTOR ROLE
    // ==========================================

    private void requireInstructor(User user) {

        if (user == null
                || !"adviser".equalsIgnoreCase(
                        user.getRole()
                )) {

            throw new ForbiddenException(
                    "A registered instructor account is required."
            );
        }
    }

    // ==========================================
    // VERIFY INVITATION STATUS
    // ==========================================

    private void requirePending(
            ProjectInvitation invitation
    ) {

        if (invitation.getStatus()
                != InvitationStatus.PENDING) {

            throw new BadRequestException(
                    "This invitation is no longer pending."
            );
        }
    }

    // ==========================================
    // RESPONSE MAPPING
    // ==========================================

    private InvitationResponse toResponse(
            ProjectInvitation invitation
    ) {

        return new InvitationResponse(
                invitation.getId(),
                invitation.getProject().getId(),
                invitation.getProject().getTitle(),
                invitation.getInvitedBy().getId(),
                invitation.getInvitedBy().getFullName(),
                invitation.getRecipient().getId(),
                invitation.getRecipient().getFullName(),
                invitation.getRecipient().getEmail(),
                invitation.getStatus().name(),
                invitation.getCreatedAt(),
                invitation.getRespondedAt()
        );
    }
}
