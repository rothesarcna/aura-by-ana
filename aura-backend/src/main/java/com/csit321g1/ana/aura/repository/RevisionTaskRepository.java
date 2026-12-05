package com.csit321g1.ana.aura.repository;

import com.csit321g1.ana.aura.model.ProjectComponent;
import com.csit321g1.ana.aura.model.RevisionTask;

import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface RevisionTaskRepository
        extends JpaRepository<RevisionTask, Long> {

    List<RevisionTask> findByProjectIdAndArchivedFalse(
            Long projectId
    );

    Optional<RevisionTask>
            findByIdAndProjectIdAndArchivedFalse(
                    Long id,
                    Long projectId
            );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            SELECT c
            FROM ProjectComponent c
            WHERE c.id = :componentId
              AND c.project.id = :projectId
              AND c.archived = false
            """)
    Optional<ProjectComponent> lockActiveComponent(
            @Param("projectId") Long projectId,
            @Param("componentId") Long componentId
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            SELECT t
            FROM RevisionTask t
            WHERE t.project.id = :projectId
              AND t.component_id.id = :componentId
              AND t.archived = false
            """)
    List<RevisionTask> findActiveSectionTasksForUpdate(
            @Param("projectId") Long projectId,
            @Param("componentId") Long componentId
    );
}