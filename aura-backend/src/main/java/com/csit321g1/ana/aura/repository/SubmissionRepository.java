
package com.csit321g1.ana.aura.repository;

import com.csit321g1.ana.aura.model.Submission;

import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface SubmissionRepository
        extends JpaRepository<Submission, Long> {

    List<Submission> findByComponent_Id(
            Long componentId
    );

    List<Submission> findByComponent_Project_Id(
            Long projectId
    );

    @Query("""
        SELECT s
        FROM Submission s
        WHERE s.component.id = :componentId
        ORDER BY s.version_number DESC, s.id DESC
        """)
    List<Submission> findVersionHistory(
            @Param("componentId") Long componentId
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
        SELECT s
        FROM Submission s
        WHERE s.component.id = :componentId
        ORDER BY s.version_number DESC, s.id DESC
        """)
    List<Submission> findVersionHistoryForUpdate(
            @Param("componentId") Long componentId
    );
}
