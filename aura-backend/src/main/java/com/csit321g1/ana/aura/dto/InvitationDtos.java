
package com.csit321g1.ana.aura.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class InvitationDtos {

    private InvitationDtos() {
    }

    public record InvitationRequest(

            @NotBlank(message = "Instructor email is required.")
            @Email(message = "Enter a valid email address.")
            @Size(max = 255)
            String email

    ) {
    }

    public record InvitationResponse(

            Long id,

            Long projectId,

            String projectTitle,

            Long invitedById,

            String invitedByName,

            Long recipientId,

            String recipientName,

            String recipientEmail,

            String status,

            Instant createdAt,

            Instant respondedAt

    ) {
    }
}
