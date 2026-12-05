
package com.csit321g1.ana.aura.dto;

import com.csit321g1.ana.aura.model.ComponentType;
import com.csit321g1.ana.aura.model.WorkStatus;
import com.fasterxml.jackson.annotation.JsonAlias;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;

public final class ComponentDtos {

    private ComponentDtos() {
    }

    /**
     * Section creation and metadata update request.
     *
     * Progress is retained for backward compatibility.
     * Actual progress is calculated from active tasks.
     */
    public record ComponentRequest(

            @NotBlank
            @Size(max = 200)
            String name,

            @Size(max = 5000)
            String description,

            ComponentType type,

            @NotNull
            @JsonAlias("due")
            LocalDate dueDate,

            @Deprecated
            @Min(0)
            @Max(100)
            Integer progress,

            Long ownerId,

            WorkStatus status

    ) {
    }

    /**
     * Submission review request.
     *
     * The expected submission ID identifies the
     * submission version being reviewed.
     *
     * Reviewer name applies to external decisions.
     * Registered adviser identity is determined
     * from the authenticated account.
     */
    public record StatusChangeRequest(

            @NotNull
            WorkStatus status,

            @Size(max = 1000)
            String note,

            @NotNull
            @Positive
            Long expectedSubmissionId,

            @Size(max = 150)
            String reviewerName

    ) {


    }

    /**
     * Server-calculated section progress and
     * actual task completion statistics.
     */
    public record ComponentResponse(

            Long id,

            Long projectId,

            String name,

            String description,

            ComponentType type,

            WorkStatus status,

            LocalDate dueDate,

            int progress,

            Long ownerId,

            String ownerName,

            boolean overdue,

            int openFeedbackCount,

            int openTaskCount,

            Instant createdAt,

            Instant updatedAt,

            int totalTaskCount,

            int completedTaskCount,

            boolean approvalConflict

    ) {
    }
}
