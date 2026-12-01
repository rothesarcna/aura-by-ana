package com.csit321g1.ana.aura.dto;

import com.csit321g1.ana.aura.model.FileKind;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class FileDtos {

    private FileDtos() {
    }

    public record LinkRequest(

        @NotNull
        FileKind kind,

        @NotBlank
        @Size(max = 255)
        String name,

        @NotBlank
        @Size(max = 2048)
        String url,

        Long componentId

    ) {
    }

    public record FileUpdateRequest(

        @NotBlank
        @Size(max = 255)
        String name,

        @Size(max = 2048)
        String url,

        Long componentId

    ) {
    }

    public record FileResponse(

        Long id,

        Long projectId,

        Long componentId,

        FileKind kind,

        String name,

        String url,

        String originalFilename,

        String contentType,

        Long sizeBytes,

        Long addedById,

        String addedBy,

        Instant createdAt,

        Instant updatedAt,

        boolean canEdit,

        boolean canDelete

    ) {
    }
}