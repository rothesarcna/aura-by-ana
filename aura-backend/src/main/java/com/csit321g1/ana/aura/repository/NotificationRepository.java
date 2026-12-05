
package com.csit321g1.ana.aura.repository;

import com.csit321g1.ana.aura.model.Notification;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;

@Repository
public interface NotificationRepository
        extends JpaRepository<Notification, Long> {

    List<Notification>
    findByUser_IdOrderByCreatedAtDescIdDesc(Long userId);

    @Query("""
        select count(n) > 0
        from Notification n
        where n.user.id = :userId
        and n.notification_type = :type
        and n.message = :message
        and n.createdAt >= :since
        """)
    boolean existsRecent(
            @Param("userId") Long userId,
            @Param("type") String type,
            @Param("message") String message,
            @Param("since") Instant since
    );

    @Query("""
        select count(n) > 0
        from Notification n
        where n.user.id = :userId
        and (
            (:projectId is null and n.project is null)
            or n.project.id = :projectId
        )
        and n.notification_type = :type
        and n.message = :message
        and n.createdAt >= :since
        """)
    boolean existsRecentInProject(
            @Param("userId") Long userId,
            @Param("projectId") Long projectId,
            @Param("type") String type,
            @Param("message") String message,
            @Param("since") Instant since
    );

    @Query("""
        select count(n) > 0
        from Notification n
        where n.user.id = :userId
        and (
            (:projectId is null and n.project is null)
            or n.project.id = :projectId
        )
        and n.notification_type = :type
        and n.message = :message
        and n.createdAt >= :since
        and (
            (:targetType is null and n.targetType is null)
            or n.targetType = :targetType
        )
        and (
            (:targetId is null and n.targetId is null)
            or n.targetId = :targetId
        )
        """)
    boolean existsRecentForTarget(
            @Param("userId") Long userId,
            @Param("projectId") Long projectId,
            @Param("type") String type,
            @Param("message") String message,
            @Param("since") Instant since,
            @Param("targetType") String targetType,
            @Param("targetId") Long targetId
    );
}
