
package com.csit321g1.ana.aura.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;

/**
 * Instructor feedback or student clarification
 * associated with a project section.
 *
 * Feedback versions preserve earlier instructions.
 * Review-generated feedback also retains its
 * originating submission.
 */
@Getter
@Setter
@Entity
@Table(name = "feedback_items")
public class Feedback {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id", nullable = false)
    private Project project;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "component_id", nullable = false)
    private ProjectComponent component_id;

    // ==========================================
    // SUBMISSION ORIGIN
    // ==========================================

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "source_submission_id")
    private Submission sourceSubmission;

    // ==========================================
    // CLARIFICATION RELATIONSHIP
    // ==========================================

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "clarifies_feedback_id")
    private Feedback clarifiesFeedback;

    // ==========================================
    // FEEDBACK INFORMATION
    // ==========================================

    @Enumerated(EnumType.STRING)
    @Column(length = 20, nullable = false)
    private FeedbackType type = FeedbackType.FEEDBACK;

    @Column(
            name = "feedback_text",
            columnDefinition = "TEXT",
            nullable = false
    )
    private String text;

    /** Person who provided the feedback. */
    private String givenBy;

    /** Date the feedback was received. */
    private LocalDate receivedOn;

    @Enumerated(EnumType.STRING)
    @Column(length = 20, nullable = false)
    private FeedbackStatus status = FeedbackStatus.OPEN;

    // ==========================================
    // VERSION HISTORY
    // ==========================================

    private int versionNumber = 1;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "previous_feedback_id")
    private Feedback previousFeedback;

    // ==========================================
    // RECORDER AND TIMESTAMPS
    // ==========================================

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "recorded_by_id")
    private User recorded_by_id;

    private Instant createdAt;

    private Instant resolvedAt;

    @PrePersist
    void onCreate() {
        createdAt = Instant.now();
    }
}
