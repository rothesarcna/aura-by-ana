package com.csit321g1.ana.aura.service;

import com.csit321g1.ana.aura.dto.NotificationDtos.NotificationResponse;
import com.csit321g1.ana.aura.exception.NotFoundException;

import com.csit321g1.ana.aura.model.Notification;
import com.csit321g1.ana.aura.model.Project;
import com.csit321g1.ana.aura.model.ProjectMember;
import com.csit321g1.ana.aura.model.User;

import com.csit321g1.ana.aura.repository.NotificationRepository;
import com.csit321g1.ana.aura.repository.ProjectMemberRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

@Service
@Transactional
public class NotificationService {

    private static final Set<String> REMINDER_TYPES =
            Set.of(
                    "TASK_OVERDUE",
                    "TASK_DUE_SOON",
                    "DEADLINE",
                    "SECTION_OVERDUE",
                    "CLARIFICATION_PENDING"
            );

    private final NotificationRepository repo;

    private final ProjectMemberRepository members;

    public NotificationService(
            NotificationRepository repo,
            ProjectMemberRepository members
    ) {
        this.repo = repo;
        this.members = members;
    }

    // ==========================================
    // PROJECT ACCESS
    // ==========================================

    private boolean canAccessProject(
            Long userId,
            Project project
    ) {

        if (userId == null) {
            return false;
        }

        // Account-level notifications.
        if (project == null) {
            return true;
        }

        if (project.isArchived()) {
            return false;
        }

        return members
                .findByProjectIdAndUserIdAndActiveTrue(
                        project.getId(),
                        userId
                )
                .isPresent();
    }

    private boolean canAccessNotification(
            Long userId,
            Notification notification
    ) {

        return notification != null
                && notification.getUser() != null
                && Objects.equals(
                        notification.getUser().getId(),
                        userId
                )
                && canAccessProject(
                        userId,
                        notification.getProject()
                );
    }

    // ==========================================
    // CREATE USER NOTIFICATION
    // ==========================================

    public void notifyUser(
            User user,
            Project project,
            String type,
            String message
    ) {
        notifyUser(
                user,
                project,
                type,
                message,
                null,
                null
        );
    }

    public void notifyUser(
            User user,
            Project project,
            String type,
            String message,
            String targetType,
            Long targetId
    ) {

        if ((targetType == null) != (targetId == null)) {
            throw new IllegalArgumentException(
                    "Notification target must contain both type and ID."
            );
        }

        if (targetType != null) {
            if (project == null
                    || targetId <= 0
                    || !Set.of(
                            "FEEDBACK",
                            "TASK",
                            "SECTION",
                            "SUBMISSION",
                            "RESOURCE",
                            "MEMBER"
                    ).contains(targetType)) {
                throw new IllegalArgumentException(
                        "Invalid notification target."
                );
            }
        }

        if (user == null
                || user.getId() == null
                || type == null
                || type.isBlank()
                || message == null
                || message.isBlank()) {

            return;
        }

        if (!canAccessProject(
                user.getId(),
                project
        )) {
            return;
        }

        String cleanType = type.trim();

        String cleanMessage = message.trim();

        // Scheduled reminders are deduplicated
        // within the same project and day.
        //
        // Actual activity events must not be
        // suppressed merely because their
        // display messages happen to match.

        if (REMINDER_TYPES.contains(cleanType)) {

            Instant since = LocalDate.now(ZoneId.of("Asia/Manila"))
                    .atStartOfDay(
                            ZoneId.of("Asia/Manila")
                    )
                    .toInstant();

            Long projectId =
                    project == null
                            ? null
                            : project.getId();

            if (repo.existsRecentForTarget(
                    user.getId(),
                    projectId,
                    cleanType,
                    cleanMessage,
                    since,
                    targetType,
                    targetId
            )) {
                return;
            }
        }

        Notification notification =
                new Notification();

        notification.setUser(user);

        notification.setProject(project);

        notification.setNotification_type(
                cleanType
        );

        notification.setMessage(
                cleanMessage
        );

        notification.setRead(false);

        notification.setTargetType(targetType);

        notification.setTargetId(targetId);

        repo.save(notification);
    }

    // ==========================================
    // NOTIFY ACTIVE PROJECT MEMBERS
    // ==========================================

    public void notifyProject(
            Project project,
            User except,
            String type,
            String message
    ) {
        notifyProject(
                project,
                except,
                type,
                message,
                null,
                null
        );
    }

    public void notifyProject(
            Project project,
            User except,
            String type,
            String message,
            String targetType,
            Long targetId
    ) {

        if (project == null
                || project.getId() == null
                || project.isArchived()) {

            return;
        }

        Long excludedUserId =
                except == null
                        ? null
                        : except.getId();

        Set<Long> notifiedUsers =
                new HashSet<>();

        for (ProjectMember member :
                members.findByProjectIdOrderByIdAsc(
                        project.getId()
                )) {

            if (!member.isActive()
                    || member.getUser() == null) {

                continue;
            }

            User recipient = member.getUser();

            Long recipientId =
                    recipient.getId();

            if (recipientId == null
                    || Objects.equals(
                            recipientId,
                            excludedUserId
                    )
                    || !notifiedUsers.add(
                            recipientId
                    )) {

                continue;
            }

            notifyUser(
                    recipient,
                    project,
                    type,
                    message,
                    targetType,
                    targetId
            );
        }
    }

    // ==========================================
    // LIST ACCESSIBLE NOTIFICATIONS
    // ==========================================

    @Transactional(readOnly = true)
    public List<NotificationResponse> list(
            Long userId
    ) {

        return accessibleNotifications(userId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    private List<Notification>
    accessibleNotifications(Long userId) {

        return repo
                .findByUser_IdOrderByCreatedAtDescIdDesc(
                        userId
                )
                .stream()
                .filter(notification ->
                        canAccessNotification(
                                userId,
                                notification
                        )
                )
                .sorted(
                        Comparator.comparing(
                                Notification::getCreatedAt,
                                Comparator.nullsLast(
                                        Comparator.reverseOrder()
                                )
                        )
                        .thenComparing(
                                Notification::getId,
                                Comparator.reverseOrder()
                        )
                )
                .toList();
    }

    // ==========================================
    // MARK INDIVIDUAL NOTIFICATION AS READ
    // ==========================================

    public NotificationResponse markRead(
            Long userId,
            Long id
    ) {

        Notification notification =
                repo.findById(id)
                        .filter(item ->
                                canAccessNotification(
                                        userId,
                                        item
                                )
                        )
                        .orElseThrow(() ->
                                new NotFoundException(
                                        "Notification not found."
                                )
                        );

        applyReadState(
                notification,
                Instant.now()
        );

        return toResponse(
                repo.save(notification)
        );
    }

    // ==========================================
    // MARK SELECTED NOTIFICATIONS AS READ
    // ==========================================

    public List<NotificationResponse> markReadBatch(
            Long userId,
            List<Long> ids
    ) {

        if (ids == null || ids.isEmpty()) {
            return List.of();
        }

        Set<Long> requestedIds =
                new HashSet<>(ids);

        List<Notification> selected =
                accessibleNotifications(userId)
                        .stream()
                        .filter(item ->
                                requestedIds.contains(
                                        item.getId()
                                )
                        )
                        .toList();

        // Reject the entire request if any ID
        // is missing or belongs to another user.

        if (selected.size()
                != requestedIds.size()) {

            throw new NotFoundException(
                    "One or more notifications "
                    + "could not be found."
            );
        }

        Instant now = Instant.now();

        selected.forEach(item ->
                applyReadState(item, now)
        );

        return repo.saveAll(selected)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    // ==========================================
    // MARK ALL ACCESSIBLE NOTIFICATIONS READ
    // ==========================================

    public List<NotificationResponse> markAllRead(
            Long userId
    ) {

        List<Notification> unread =
                accessibleNotifications(userId)
                        .stream()
                        .filter(item ->
                                !item.isRead()
                                || item.getRead_at() == null
                        )
                        .toList();

        Instant now = Instant.now();

        unread.forEach(item ->
                applyReadState(item, now)
        );

        repo.saveAll(unread);

        return list(userId);
    }

    // ==========================================
    // READ STATE
    // ==========================================

    private void applyReadState(
            Notification notification,
            Instant now
    ) {

        notification.setRead(true);

        if (notification.getRead_at() == null) {

            notification.setRead_at(now);
        }
    }

    // ==========================================
    // RESPONSE MAPPING
    // ==========================================

    private NotificationResponse toResponse(
            Notification notification
    ) {

        Project project =
                notification.getProject();

        return new NotificationResponse(
                notification.getId(),
                notification.getNotification_type(),
                notification.getMessage(),
                notification.isRead(),
                notification.getCreatedAt(),
                project == null
                        ? null
                        : project.getId(),
                project == null
                        ? null
                        : project.getTitle(),
                notification.getTargetType(),
                notification.getTargetId()
        );
    }
}