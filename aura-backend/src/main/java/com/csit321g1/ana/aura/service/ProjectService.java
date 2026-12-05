
package com.csit321g1.ana.aura.service;

import com.csit321g1.ana.aura.exception.ForbiddenException;

import com.csit321g1.ana.aura.dto.ProjectDtos.MemberRequest;
import com.csit321g1.ana.aura.dto.ProjectDtos.ProjectRequest;
import com.csit321g1.ana.aura.dto.ProjectDtos.ProjectResponse;

import com.csit321g1.ana.aura.model.HistoryType;
import com.csit321g1.ana.aura.model.Project;
import com.csit321g1.ana.aura.model.ProjectMember;
import com.csit321g1.ana.aura.model.User;
import com.csit321g1.ana.aura.model.WorkStatus;

import com.csit321g1.ana.aura.repository.ProjectMemberRepository;
import com.csit321g1.ana.aura.repository.ProjectRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional
public class ProjectService {

    private final ProjectRepository projects;
    private final ProjectMemberRepository members;
    private final AccessService access;
    private final SnapshotService snapshots;
    private final HistoryService history;
    private final MemberService memberService;

    public ProjectService(
            ProjectRepository projects,
            ProjectMemberRepository members,
            AccessService access,
            SnapshotService snapshots,
            HistoryService history,
            MemberService memberService
    ) {

        this.projects = projects;
        this.members = members;
        this.access = access;
        this.snapshots = snapshots;
        this.history = history;
        this.memberService = memberService;
    }

    // ==========================================
    // CREATE PROJECT
    // ==========================================

    public ProjectResponse create(
            Long userId,
            ProjectRequest req
    ) {

        User user = access.requireUser(userId);

        if (!"student".equalsIgnoreCase(user.getRole())) {

            throw new ForbiddenException(
                    "Only student accounts can create academic projects."
            );
        }

        Project project = new Project();

        apply(project, req);

        project.setStatus(
                req.status() == null
                    ? WorkStatus.PENDING
                    : req.status()
        );

        // Ownership is determined by
        // the authenticated user account.
        project.setOwner(user);

        project = projects.save(project);

        // Create the owner's membership.
        createOwnerMembership(project, user);

        history.entry(
                project,
                user,
                HistoryType.PROJECT,
                "Created project \""
                        + project.getTitle()
                        + "\""
        ).save();

        // Add registered initial members.
        addInitialMembers(
                project,
                user,
                req.members()
        );

        return snapshots.load(project)
                .toProject();
    }

    // ==========================================
    // CREATE OWNER MEMBERSHIP
    // ==========================================

    private void createOwnerMembership(
            Project project,
            User user
    ) {

        ProjectMember owner =
                new ProjectMember();

        owner.setProject(project);
        owner.setUser(user);

        // Identity comes from the actual account.
        owner.setName(user.getFullName());
        owner.setEmail(user.getEmail());

        // Academic role is descriptive only.
        owner.setRole(AcademicRole.OWNER_ROLE);

        owner.setActive(true);

        members.saveAndFlush(owner);
    }

    // ==========================================
    // ADD INITIAL REGISTERED MEMBERS
    // ==========================================

    private void addInitialMembers(
            Project project,
            User owner,
            List<String> requestedMembers
    ) {

        if (requestedMembers == null
                || requestedMembers.isEmpty()) {

            return;
        }

        Set<String> seen = new HashSet<>();

        // Prevent duplicate owner membership.
        if (owner.getEmail() != null) {

            seen.add(
                    owner.getEmail()
                            .trim()
                            .toLowerCase(Locale.ROOT)
            );
        }

        for (String raw : requestedMembers) {

            String email = Text.clean(raw);

            if (email == null) {
                continue;
            }

            email = email.toLowerCase(
                    Locale.ROOT
            );

            // Ignore duplicate email entries.
            if (!seen.add(email)) {
                continue;
            }

            // Delegate account validation,
            // membership creation and history
            // recording to MemberService.
            MemberRequest request =
                    new MemberRequest(
                        null,
                        email,
                        AcademicRole.DEFAULT_ROLE,
                        null
                    );

            memberService.add(
                    owner.getId(),
                    project.getId(),
                    request
            );
        }
    }

    // ==========================================
    // LIST ACCESSIBLE PROJECTS
    // ==========================================

    @Transactional(readOnly = true)
    public List<ProjectResponse> list(
            Long userId
    ) {

        User user = access.requireUser(userId);

        return members
                .findByUserIdAndActiveTrueAndProjectArchivedFalse(
                        user.getId()
                )
                .stream()
                .map(ProjectMember::getProject)
                .distinct()
                .sorted(
                    Comparator
                        .comparing(Project::getId)
                        .reversed()
                )
                .map(project ->
                    snapshots.load(project)
                            .toProject()
                )
                .collect(Collectors.toList());
    }

    // ==========================================
    // GET PROJECT DETAILS
    // ==========================================

    @Transactional(readOnly = true)
    public ProjectResponse get(
            Long userId,
            Long projectId
    ) {

        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

        return snapshots.load(ctx.project())
                .toProject();
    }

    // ==========================================
    // UPDATE PROJECT SETTINGS
    // ==========================================

    public ProjectResponse update(
            Long userId,
            Long projectId,
            ProjectRequest req
    ) {

        // Only the actual owner can update
        // project-level settings.
        AccessService.ProjectAccess ctx =
                access.requireOwner(
                        projectId,
                        userId
                );

        Project project = ctx.project();

        WorkStatus oldStatus =
                project.getStatus() == null
                    ? WorkStatus.PENDING
                    : project.getStatus();

        List<String> changes =
                new ArrayList<>();

        // ======================================
        // TRACK PROJECT DETAIL CHANGES
        // ======================================

        Text.diff(
                changes,
                "title",
                project.getTitle(),
                Text.clean(req.title())
        );

        Text.diff(
                changes,
                "type",
                project.getType(),
                Text.clean(req.type())
        );

        Text.diff(
                changes,
                "adviser",
                project.getAdviser(),
                Text.clean(req.adviser())
        );

        Text.diff(
                changes,
                "semester",
                project.getSemester(),
                Text.clean(req.semester())
        );

        Text.diff(
                changes,
                "subject/section",
                project.getSubjectSection(),
                Text.clean(req.subjectSection())
        );

        Text.diff(
                changes,
                "deadline",
                project.getDeadline(),
                req.deadline()
        );

        Text.diffQuiet(
                changes,
                "description",
                project.getDescription(),
                Text.clean(req.description())
        );

        Text.diffQuiet(
                changes,
                "start date",
                project.getStartDate(),
                Text.clean(req.startDate())
        );

        // ======================================
        // APPLY PROJECT DETAILS
        // ======================================

        apply(project, req);

        if (req.status() != null) {

            project.setStatus(req.status());
        }

        projects.save(project);

        // ======================================
        // RECORD PROJECT DETAIL HISTORY
        // ======================================

        if (!changes.isEmpty()) {

            history.entry(
                    project,
                    ctx.user(),
                    HistoryType.PROJECT,
                    "Updated project details ("
                        + String.join("; ", changes)
                        + ")"
            ).save();
        }

        // ======================================
        // RECORD STATUS CHANGE HISTORY
        // ======================================

        if (req.status() != null
                && req.status() != oldStatus) {

            history.entry(
                    project,
                    ctx.user(),
                    HistoryType.STATUS_CHANGE,
                    "Project status changed from "
                        + oldStatus.getLabel()
                        + " to "
                        + req.status().getLabel()
            )
            .values(
                    oldStatus.getLabel(),
                    req.status().getLabel()
            )
            .save();
        }

        return snapshots.load(project)
                .toProject();
    }

    // ==========================================
    // ARCHIVE PROJECT
    // ==========================================

    public void delete(
            Long userId,
            Long projectId
    ) {

        AccessService.ProjectAccess ctx =
                access.requireOwner(
                        projectId,
                        userId
                );

        Project project = ctx.project();

        // Soft deletion preserves all
        // associated project records.
        project.setArchived(true);

        projects.save(project);

        history.entry(
                project,
                ctx.user(),
                HistoryType.PROJECT,
                "Deleted (archived) project \""
                        + project.getTitle()
                        + "\""
        ).save();
    }

    // ==========================================
    // APPLY PROJECT REQUEST
    // ==========================================

    private void apply(
            Project project,
            ProjectRequest req
    ) {

        project.setTitle(
                Text.clean(req.title())
        );

        project.setType(
                Text.clean(req.type())
        );

        project.setAdviser(
                Text.clean(req.adviser())
        );

        project.setStartDate(
                Text.clean(req.startDate())
        );

        project.setDescription(
                Text.clean(req.description())
        );

        project.setSemester(
                Text.clean(req.semester())
        );

        project.setSubjectSection(
                Text.clean(req.subjectSection())
        );

        project.setDeadline(
                req.deadline()
        );
    }
}
