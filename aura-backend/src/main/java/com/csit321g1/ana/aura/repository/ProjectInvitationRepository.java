
package com.csit321g1.ana.aura.repository;

import com.csit321g1.ana.aura.model.InvitationStatus;
import com.csit321g1.ana.aura.model.ProjectInvitation;

import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ProjectInvitationRepository
        extends JpaRepository<ProjectInvitation, Long> {

    Optional<ProjectInvitation>
            findByProjectIdAndRecipientId(
                    Long projectId,
                    Long recipientId
            );

    List<ProjectInvitation>
            findByProjectIdOrderByCreatedAtDesc(
                    Long projectId
            );

    List<ProjectInvitation>
            findByRecipientIdAndStatusAndProjectArchivedFalseOrderByCreatedAtDesc(
                    Long recipientId,
                    InvitationStatus status
            );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            SELECT i
            FROM ProjectInvitation i
            WHERE i.id = :id
            """)
    Optional<ProjectInvitation> findForUpdate(
            @Param("id") Long id
    );
}
