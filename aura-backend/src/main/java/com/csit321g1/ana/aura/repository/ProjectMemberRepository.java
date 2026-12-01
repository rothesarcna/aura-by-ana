
package com.csit321g1.ana.aura.repository;

import com.csit321g1.ana.aura.model.ProjectMember;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ProjectMemberRepository
        extends JpaRepository<ProjectMember, Long> {

    // ==========================================
    // PROJECT MEMBERS
    // ==========================================

    /**
     * Retrieve all project members, including
     * inactive members for historical records.
     */
    List<ProjectMember> findByProjectIdOrderByIdAsc(
            Long projectId
    );

    /**
     * Retrieve active members of a project.
     */
    List<ProjectMember> findByProjectIdAndActiveTrueOrderByIdAsc(
            Long projectId
    );

    /**
     * Find a membership belonging to a specific
     * project, including inactive memberships.
     */
    Optional<ProjectMember> findByIdAndProjectId(
            Long id,
            Long projectId
    );

    // ==========================================
    // REGISTERED ACCOUNT MEMBERSHIP
    // ==========================================

    /**
     * Find an active membership linked to
     * a registered user account.
     */
    Optional<ProjectMember> findByProjectIdAndUserIdAndActiveTrue(
            Long projectId,
            Long userId
    );

    /**
     * Check whether a registered user already
     * has an active membership.
     */
    boolean existsByProjectIdAndUserIdAndActiveTrue(
            Long projectId,
            Long userId
    );

    /**
     * Find all memberships associated with
     * a registered user, including inactive ones.
     *
     * Ordered by ID to safely handle legacy
     * duplicate membership records.
     */
    List<ProjectMember> findByProjectIdAndUserIdOrderByIdAsc(
            Long projectId,
            Long userId
    );

    /**
     * Find the most recent inactive membership
     * for safe membership reactivation.
     */
    Optional<ProjectMember>
            findFirstByProjectIdAndUserIdAndActiveFalseOrderByIdDesc(
                    Long projectId,
                    Long userId
            );

    // ==========================================
    // LEGACY MEMBERSHIP MIGRATION
    // ==========================================

    /**
     * Find existing name-only memberships
     * that have no linked user account.
     */
    List<ProjectMember> findByProjectIdAndUserIsNullOrderByIdAsc(
            Long projectId
    );

    /**
     * Find active legacy memberships with
     * a matching email address.
     *
     * These records must be validated before
     * linking them to registered accounts.
     */
    List<ProjectMember>
            findByProjectIdAndEmailIgnoreCaseAndUserIsNullAndActiveTrueOrderByIdAsc(
                    Long projectId,
                    String email
            );

    // ==========================================
    // USER PROJECT ACCESS
    // ==========================================

    /**
     * Retrieve active memberships belonging
     * to non-archived projects.
     */
    List<ProjectMember>
            findByUserIdAndActiveTrueAndProjectArchivedFalse(
                    Long userId
            );

    /**
     * Count active project members.
     */
    long countByProjectIdAndActiveTrue(
            Long projectId
    );

    /**
     * Count active project members with
     * registered user accounts.
     */
    long countByProjectIdAndActiveTrueAndUserIsNotNull(
            Long projectId
    );
}
