
package com.csit321g1.ana.aura.repository;

import com.csit321g1.ana.aura.model.Feedback;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface FeedbackRepository
        extends JpaRepository<Feedback, Long> {

    // ==========================================
    // PROJECT FEEDBACK
    // ==========================================

    List<Feedback> findByProjectId(
            Long projectId
    );

    Optional<Feedback> findByIdAndProjectId(
            Long id,
            Long projectId
    );

    // ==========================================
    // FEEDBACK VERSION HISTORY
    // ==========================================

    Optional<Feedback> findFirstByPreviousFeedbackId(
            Long previousFeedbackId
    );

    // ==========================================
    // SUBMISSION-GENERATED FEEDBACK
    // ==========================================

    List<Feedback>
            findByProjectIdAndSourceSubmission_IdOrderByIdAsc(
                    Long projectId,
                    Long submissionId
            );

    boolean existsByProjectIdAndSourceSubmission_Id(
            Long projectId,
            Long submissionId
    );
}
