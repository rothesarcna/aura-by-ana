package com.csit321g1.ana.aura.controller;

import com.csit321g1.ana.aura.dto.FileDtos.FileResponse;
import com.csit321g1.ana.aura.dto.FileDtos.FileUpdateRequest;
import com.csit321g1.ana.aura.dto.FileDtos.LinkRequest;

import com.csit321g1.ana.aura.service.ProjectFileService;

import jakarta.validation.Valid;

import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import org.springframework.security.core.annotation.AuthenticationPrincipal;

import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.List;

@RestController
@RequestMapping("/api/projects/{projectId}/files")
public class ProjectFileController {

    private final ProjectFileService service;

    public ProjectFileController(
            ProjectFileService service
    ) {
        this.service = service;
    }

    // ==========================================
    // LIST DOCUMENTS
    // ==========================================

    @GetMapping
    public ResponseEntity<List<FileResponse>> list(

            @AuthenticationPrincipal(
                expression = "T(java.lang.Long).valueOf(#this)"
            )
            Long userId,

            @PathVariable Long projectId

    ) {

        return ResponseEntity.ok(
                service.list(userId, projectId)
        );
    }

    // ==========================================
    // GET DOCUMENT METADATA
    // ==========================================

    @GetMapping("/{fileId}")
    public ResponseEntity<FileResponse> get(

            @AuthenticationPrincipal(
                expression = "T(java.lang.Long).valueOf(#this)"
            )
            Long userId,

            @PathVariable Long projectId,

            @PathVariable Long fileId

    ) {

        return ResponseEntity.ok(
                service.get(
                        userId,
                        projectId,
                        fileId
                )
        );
    }

    // ==========================================
    // CREATE LINK OR REFERENCE
    // ==========================================

    @PostMapping(
        consumes = MediaType.APPLICATION_JSON_VALUE
    )
    public ResponseEntity<FileResponse> addLink(

            @AuthenticationPrincipal(
                expression = "T(java.lang.Long).valueOf(#this)"
            )
            Long userId,

            @PathVariable Long projectId,

            @Valid
            @RequestBody LinkRequest request

    ) {

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(
                        service.addLink(
                                userId,
                                projectId,
                                request
                        )
                );
    }

    // ==========================================
    // UPLOAD BINARY FILE
    // ==========================================

    @PostMapping(
        value = "/upload",
        consumes = MediaType.MULTIPART_FORM_DATA_VALUE
    )
    public ResponseEntity<FileResponse> upload(

            @AuthenticationPrincipal(
                expression = "T(java.lang.Long).valueOf(#this)"
            )
            Long userId,

            @PathVariable Long projectId,

            @RequestParam(
                name = "name",
                required = false
            )
            String name,

            @RequestParam(
                name = "componentId",
                required = false
            )
            Long componentId,

            @RequestParam("file")
            MultipartFile file

    ) {

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(
                        service.upload(
                                userId,
                                projectId,
                                name,
                                componentId,
                                file
                        )
                );
    }

    // ==========================================
    // UPDATE DOCUMENT
    // ==========================================

    @PutMapping("/{fileId}")
    public ResponseEntity<FileResponse> update(

            @AuthenticationPrincipal(
                expression = "T(java.lang.Long).valueOf(#this)"
            )
            Long userId,

            @PathVariable Long projectId,

            @PathVariable Long fileId,

            @Valid
            @RequestBody FileUpdateRequest request

    ) {

        return ResponseEntity.ok(
                service.update(
                        userId,
                        projectId,
                        fileId,
                        request
                )
        );
    }

    // ==========================================
    // DOWNLOAD FILE
    // ==========================================

    @GetMapping("/{fileId}/download")
    public ResponseEntity<byte[]> download(

            @AuthenticationPrincipal(
                expression = "T(java.lang.Long).valueOf(#this)"
            )
            Long userId,

            @PathVariable Long projectId,

            @PathVariable Long fileId

    ) {

        ProjectFileService.DownloadResponse result =
                service.download(
                        userId,
                        projectId,
                        fileId
                );

        String disposition =
                ContentDisposition
                        .attachment()
                        .filename(
                                result.filename(),
                                StandardCharsets.UTF_8
                        )
                        .build()
                        .toString();

        return ResponseEntity.ok()

                // Force downloads rather than rendering
                // untrusted uploaded content in the browser.

                .contentType(
                        MediaType.APPLICATION_OCTET_STREAM
                )

                .header(
                        HttpHeaders.CONTENT_DISPOSITION,
                        disposition
                )

                .header(
                        "X-Content-Type-Options",
                        "nosniff"
                )

                .cacheControl(
                        CacheControl.noStore()
                )

                .contentLength(
                        result.content().length
                )

                .body(result.content());
    }

    // ==========================================
    // ARCHIVE DOCUMENT
    // ==========================================

    @DeleteMapping("/{fileId}")
    public ResponseEntity<Void> delete(

            @AuthenticationPrincipal(
                expression = "T(java.lang.Long).valueOf(#this)"
            )
            Long userId,

            @PathVariable Long projectId,

            @PathVariable Long fileId

    ) {

        service.delete(
                userId,
                projectId,
                fileId
        );

        return ResponseEntity
                .noContent()
                .build();
    }
}