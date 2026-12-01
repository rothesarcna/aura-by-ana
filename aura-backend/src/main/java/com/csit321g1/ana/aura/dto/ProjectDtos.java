package com.csit321g1.ana.aura.dto;

import com.csit321g1.ana.aura.model.WorkStatus;
import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class ProjectDtos {

    private ProjectDtos() {
    }

    // ==========================================
    // PROJECT REQUEST
    // ==========================================

    public record ProjectRequest(

            @NotBlank
            @Size(max = 200)
            String title,

            @Size(max = 100)
            String type,

            @JsonAlias("professor")
            @Size(max = 150)
            String adviser,

            @Size(max = 50)
            String startDate,

            @Size(max = 5000)
            String description,

            @Size(max = 100)
            String semester,

            @Size(max = 100)
            String subjectSection,

            LocalDate deadline,

            WorkStatus status,

            List<@Size(max = 200) String> members

    ) {
    }

    // ==========================================
    // MEMBER REQUEST
    // ==========================================

    public record MemberRequest(

            @Size(max = 150)
            String name,

            @Size(max = 200)
            String email,

            @Size(max = 100)
            String role,

            @Size(max = 2000)
            String responsibilities

    ) {
    }

    // ==========================================
    // MEMBER RESPONSE
    // ==========================================

    public record MemberResponse(

            Long id,
            String name,
            String email,

            // Descriptive academic team role.
            String role,

            Long userId,
            boolean registered,
            boolean active,
            String responsibilities,

            // Actual project ownership.
            boolean owner,

            // Derived workload statistics.
            int assignedTaskCount,
            int completedTaskCount,
            int openTaskCount,
            int overdueTaskCount,
            int ownedComponentCount,
            int taskCompletionRate,

            // Actual registered account role.
            // Independent of academic team role.
            String accountRole

    ) {

        // Compatibility constructor for existing
        // callers using the workload statistics.

        public MemberResponse(
                Long id,
                String name,
                String email,
                String role,
                Long userId,
                boolean registered,
                boolean active,
                String responsibilities,
                boolean owner,
                int assignedTaskCount,
                int completedTaskCount,
                int openTaskCount,
                int overdueTaskCount,
                int ownedComponentCount,
                int taskCompletionRate
        ) {

            this(
                    id,
                    name,
                    email,
                    role,
                    userId,
                    registered,
                    active,
                    responsibilities,
                    owner,
                    assignedTaskCount,
                    completedTaskCount,
                    openTaskCount,
                    overdueTaskCount,
                    ownedComponentCount,
                    taskCompletionRate,
                    null
            );
        }

        // Compatibility constructor for older
        // callers using the original DTO structure.

        public MemberResponse(
                Long id,
                String name,
                String email,
                String role,
                Long userId,
                boolean registered,
                boolean active,
                String responsibilities
        ) {

            this(
                    id,
                    name,
                    email,
                    role,
                    userId,
                    registered,
                    active,
                    responsibilities,
                    false,
                    0,
                    0,
                    0,
                    0,
                    0,
                    0,
                    null
            );
        }
    }

    // ==========================================
    // PROJECT RESPONSE
    // ==========================================

    public record ProjectResponse(

            Long id,
            String title,
            String type,
            String adviser,
            String professor,
            String startDate,
            String description,
            String semester,
            String subjectSection,
            LocalDate deadline,
            WorkStatus status,
            int progress,
            int componentCount,
            int openTaskCount,
            int unresolvedFeedbackCount,
            Long ownerId,
            List<MemberResponse> members,
            Instant createdAt,
            Instant updatedAt

    ) {
    }
}