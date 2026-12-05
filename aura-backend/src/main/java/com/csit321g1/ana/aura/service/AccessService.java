package com.csit321g1.ana.aura.service;

import com.csit321g1.ana.aura.exception.BadRequestException;
import com.csit321g1.ana.aura.exception.ForbiddenException;
import com.csit321g1.ana.aura.exception.NotFoundException;
import com.csit321g1.ana.aura.exception.UnauthorizedException;

import com.csit321g1.ana.aura.model.Feedback;
import com.csit321g1.ana.aura.model.Project;
import com.csit321g1.ana.aura.model.ProjectComponent;
import com.csit321g1.ana.aura.model.ProjectMember;
import com.csit321g1.ana.aura.model.RevisionTask;
import com.csit321g1.ana.aura.model.User;

import com.csit321g1.ana.aura.repository.FeedbackRepository;
import com.csit321g1.ana.aura.repository.ProjectComponentRepository;
import com.csit321g1.ana.aura.repository.ProjectMemberRepository;
import com.csit321g1.ana.aura.repository.ProjectRepository;
import com.csit321g1.ana.aura.repository.RevisionTaskRepository;
import com.csit321g1.ana.aura.repository.UserRepository;

import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Objects;

@Service
@Transactional(readOnly = true)
public class AccessService {

    // ==========================================
    // PROJECT ACCESS CONTEXT
    // ==========================================

    public record ProjectAccess(
            User user,
            Project project,
            ProjectMember member
    ) {

        /**
         * Ownership is determined by the actual
         * project owner account, never role text.
         */
        public boolean isOwner() {

            return project != null
                    && project.getOwner() != null
                    && user != null
                    && user.getId() != null
                    && Objects.equals(
                        project.getOwner().getId(),
                        user.getId()
                    );
        }

        /**
         * Check whether a membership belongs
         * to the authenticated project member.
         */
        public boolean isSelf(
                ProjectMember target
        ) {

            return member != null
                    && member.getId() != null
                    && target != null
                    && Objects.equals(
                        member.getId(),
                        target.getId()
                    );
        }

        /**
         * Check whether a task is assigned
         * to the authenticated project member.
         */
        public boolean isAssignedToSelf(
                RevisionTask task
        ) {

            return task != null
                    && isSelf(task.getAssignee_id());
        }
    }

    // ==========================================
    // REPOSITORIES
    // ==========================================

    private final UserRepository users;
    private final ProjectRepository projects;
    private final ProjectMemberRepository members;
    private final ProjectComponentRepository components;
    private final FeedbackRepository feedback;
    private final RevisionTaskRepository tasks;

    public AccessService(
            UserRepository users,
            ProjectRepository projects,
            ProjectMemberRepository members,
            ProjectComponentRepository components,
            FeedbackRepository feedback,
            RevisionTaskRepository tasks
    ) {

        this.users = users;
        this.projects = projects;
        this.members = members;
        this.components = components;
        this.feedback = feedback;
        this.tasks = tasks;
    }

    // ==========================================
    // AUTHENTICATED USER IDENTITY
    // ==========================================

    public Long authenticatedUserId() {

        Authentication authentication =
                SecurityContextHolder
                        .getContext()
                        .getAuthentication();

        if (authentication == null
                || !authentication.isAuthenticated()
                || authentication
                    instanceof AnonymousAuthenticationToken) {

            throw new UnauthorizedException(
                    "You must sign in first."
            );
        }

        try {

            return Long.valueOf(
                    authentication.getName()
            );

        } catch (NumberFormatException e) {

            throw new UnauthorizedException(
                    "Invalid session. "
                    + "Please sign in again."
            );
        }
    }

    // ==========================================
    // REQUIRE AUTHENTICATED ACCOUNT
    // ==========================================

    public User requireUser(Long userId) {

        Long authenticatedId =
                authenticatedUserId();

        // Prevent user impersonation.
        if (userId != null
                && !authenticatedId.equals(userId)) {

            throw new UnauthorizedException(
                    "Invalid user identity."
            );
        }

        return users
                .findById(authenticatedId)
                .orElseThrow(() ->
                        new UnauthorizedException(
                            "Your account could not "
                            + "be found. Please sign "
                            + "in again."
                        )
                );
    }

    // ==========================================
    // REQUIRE ACTIVE PROJECT MEMBERSHIP
    // ==========================================

    public ProjectAccess require(
            Long projectId,
            Long userId
    ) {

        User user = requireUser(userId);

        if (projectId == null) {

            throw new BadRequestException(
                    "projectId is required."
            );
        }

        Project project = projects
                .findById(projectId)
                .filter(p -> !p.isArchived())
                .orElseThrow(() ->
                        new NotFoundException(
                            "Project not found."
                        )
                );

        ProjectMember member = members
                .findByProjectIdAndUserIdAndActiveTrue(
                        projectId,
                        user.getId()
                )
                .orElseThrow(() ->
                        new NotFoundException(
                            "Project not found."
                        )
                );

        return new ProjectAccess(
                user,
                project,
                member
        );
    }

    public ProjectAccess requireStudent(Long projectId, Long userId) {
        ProjectAccess ctx = require(projectId, userId);
        if (!"student".equalsIgnoreCase(ctx.user().getRole())) {
            throw new ForbiddenException("Only student accounts can modify academic work.");
        }
        return ctx;
    }

    // ==========================================
    // REQUIRE PROJECT OWNERSHIP
    // ==========================================

    public ProjectAccess requireOwner(
            Long projectId,
            Long userId
    ) {

        ProjectAccess ctx =
                require(projectId, userId);

        requireOwner(ctx);

        return ctx;
    }

    /**
     * Reuse an already validated access context.
     */
    public void requireOwner(
            ProjectAccess ctx
    ) {

        if (ctx == null || !ctx.isOwner()) {

            throw new ForbiddenException(
                    "Only the project owner "
                    + "can perform this action."
            );
        }
    }

    /**
     * Determine whether a membership represents
     * the actual project owner.
     */
    public boolean isProjectOwner(
            Project project,
            ProjectMember member
    ) {

        return project != null
                && project.getOwner() != null
                && project.getOwner().getId() != null
                && member != null
                && member.getUser() != null
                && Objects.equals(
                    project.getOwner().getId(),
                    member.getUser().getId()
                );
    }

    // ==========================================
    // TASK ASSIGNMENT PERMISSIONS
    // OPTION A â€” CONTROLLED COLLABORATION
    // ==========================================

    /**
     * Resolve an assignment requested by
     * an authenticated project member.
     *
     * Owner:
     * - May assign to any active registered member.
     * - May leave a task unassigned.
     *
     * Ordinary member:
     * - May assign only to themselves.
     * - Cannot assign to another member.
     * - Cannot leave a newly created task unassigned.
     */
    public ProjectMember requireTaskAssignment(
            ProjectAccess ctx,
            Long memberId
    ) {

        if (memberId == null) {

            if (ctx.isOwner()) {
                return null;
            }

            throw new ForbiddenException(
                    "Project members must assign "
                    + "their tasks to themselves."
            );
        }

        // Resolve the membership inside
        // the current project.
        ProjectMember target = registeredAssignee(
                ctx.project().getId(),
                memberId
        );

        if (!ctx.isOwner()
                && !ctx.isSelf(target)) {

            throw new ForbiddenException(
                    "Only the project owner "
                    + "can assign tasks to "
                    + "other team members."
            );
        }

        return target;
    }

    // ==========================================
    // TASK UPDATE PERMISSIONS
    // ==========================================

    /**
     * Owner may update any project task.
     * Ordinary members may update only
     * tasks assigned to themselves.
     */
    public void requireTaskUpdate(
            ProjectAccess ctx,
            RevisionTask task
    ) {

        requireTaskInProject(ctx, task);

        if (ctx.isOwner()) {
            return;
        }

        if (!ctx.isAssignedToSelf(task)) {

            throw new ForbiddenException(
                    "You can only update tasks "
                    + "assigned to you."
            );
        }
    }

    // ==========================================
    // TASK DELETION PERMISSIONS
    // ==========================================

    /**
     * Only the project owner may archive
     * or delete project tasks.
     */
    public void requireTaskDelete(
            ProjectAccess ctx,
            RevisionTask task
    ) {

        requireTaskInProject(ctx, task);

        requireOwner(ctx);
    }

    /**
     * Ensure a task belongs to the project
     * represented by the access context.
     */
    private void requireTaskInProject(
            ProjectAccess ctx,
            RevisionTask task
    ) {

        if (task == null
                || task.getId() == null) {

            throw new NotFoundException(
                    "Task not found in this project."
            );
        }

        // Reuse the project-scoped lookup
        // instead of trusting a supplied task ID.
        task(
                ctx.project().getId(),
                task.getId()
        );
    }

    // ==========================================
    // COMPONENT ARCHIVE PERMISSIONS
    // ==========================================

    public void requireComponentArchive(
            ProjectAccess ctx,
            Long componentId
    ) {

        requireOwner(ctx);

        component(
                ctx.project().getId(),
                componentId
        );
    }

    // ==========================================
    // PROJECT-SCOPED COMPONENT LOOKUP
    // ==========================================

    public ProjectComponent component(
            Long projectId,
            Long componentId
    ) {

        if (componentId == null) {

            throw new BadRequestException(
                    "componentId is required."
            );
        }

        return components
                .findByIdAndProjectIdAndArchivedFalse(
                        componentId,
                        projectId
                )
                .orElseThrow(() ->
                        new NotFoundException(
                            "Component not found "
                            + "in this project."
                        )
                );
    }

    // ==========================================
    // PROJECT-SCOPED FEEDBACK LOOKUP
    // ==========================================

    public Feedback feedback(
            Long projectId,
            Long feedbackId
    ) {

        if (feedbackId == null) {

            throw new BadRequestException(
                    "feedbackId is required."
            );
        }

        Feedback item = feedback
                .findByIdAndProjectId(
                        feedbackId,
                        projectId
                )
                .orElseThrow(() ->
                        new NotFoundException(
                            "Feedback not found "
                            + "in this project."
                        )
                );

        if (item.getComponent_id() == null
                || item.getComponent_id()
                        .isArchived()) {

            throw new NotFoundException(
                    "Feedback not found "
                    + "in this project."
            );
        }

        return item;
    }

    // ==========================================
    // PROJECT-SCOPED TASK LOOKUP
    // ==========================================

    public RevisionTask task(
            Long projectId,
            Long taskId
    ) {

        if (taskId == null) {

            throw new BadRequestException(
                    "taskId is required."
            );
        }

        return tasks
                .findByIdAndProjectIdAndArchivedFalse(
                        taskId,
                        projectId
                )
                .orElseThrow(() ->
                        new NotFoundException(
                            "Task not found "
                            + "in this project."
                        )
                );
    }

    // ==========================================
    // EXISTING ASSIGNEE LOOKUP
    // ==========================================

    /**
     * Preserved temporarily for compatibility
     * with services that have not yet migrated
     * to registered-only assignment.
     */
    public ProjectMember assignee(
            Long projectId,
            Long memberId
    ) {

        if (memberId == null) {
            return null;
        }

        return members
                .findByIdAndProjectId(
                        memberId,
                        projectId
                )
                .filter(ProjectMember::isActive)
                .orElseThrow(() ->
                        new BadRequestException(
                            "The assignee must be "
                            + "an active member "
                            + "of this project."
                        )
                );
    }

    // ==========================================
    // REGISTERED ASSIGNEE LOOKUP
    // ==========================================

    /**
     * New assignments must reference active
     * memberships linked to actual accounts.
     */
    public ProjectMember registeredAssignee(
            Long projectId,
            Long memberId
    ) {

        ProjectMember target =
                assignee(projectId, memberId);

        if (target == null) {
            return null;
        }

        if (target.getUser() == null) {

            throw new BadRequestException(
                    "This member is not linked "
                    + "to a registered AURA account. "
                    + "Link their account before "
                    + "assigning tasks."
            );
        }

        if (!"student".equalsIgnoreCase(
                target.getUser().getRole()
        )) {
            throw new BadRequestException(
                    "Revision tasks can only be "
                    + "assigned to registered students."
            );
        }

        return target;
    }

    // ==========================================
    // PROJECT-SCOPED MEMBER LOOKUP
    // ==========================================

    public ProjectMember member(
            Long projectId,
            Long memberId
    ) {

        if (memberId == null) {

            throw new BadRequestException(
                    "memberId is required."
            );
        }

        return members
                .findByIdAndProjectId(
                        memberId,
                        projectId
                )
                .filter(ProjectMember::isActive)
                .orElseThrow(() ->
                        new NotFoundException(
                            "Member not found "
                            + "in this project."
                        )
                );
    }
}
