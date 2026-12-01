package com.csit321g1.ana.aura.repository;

import com.csit321g1.ana.aura.model.FileKind;
import com.csit321g1.ana.aura.model.ProjectFile;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ProjectFileRepository
        extends JpaRepository<ProjectFile, Long> {

    List<ProjectFile>
        findByProject_IdAndArchivedFalseOrderByCreatedAtDescIdDesc(
            Long projectId
        );

    Optional<ProjectFile>
        findByIdAndProject_IdAndArchivedFalse(
            Long id,
            Long projectId
        );

    boolean existsByProject_IdAndKindAndUrlAndArchivedFalse(
        Long projectId,
        FileKind kind,
        String url
    );

    boolean existsByProject_IdAndKindAndUrlAndArchivedFalseAndIdNot(
        Long projectId,
        FileKind kind,
        String url,
        Long id
    );
}