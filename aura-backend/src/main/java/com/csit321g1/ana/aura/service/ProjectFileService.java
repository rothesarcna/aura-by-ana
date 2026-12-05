package com.csit321g1.ana.aura.service;

import com.csit321g1.ana.aura.dto.FileDtos.FileResponse;
import com.csit321g1.ana.aura.dto.FileDtos.FileUpdateRequest;
import com.csit321g1.ana.aura.dto.FileDtos.LinkRequest;

import com.csit321g1.ana.aura.exception.BadRequestException;
import com.csit321g1.ana.aura.exception.ForbiddenException;
import com.csit321g1.ana.aura.exception.NotFoundException;

import com.csit321g1.ana.aura.model.FileKind;
import com.csit321g1.ana.aura.model.ProjectComponent;
import com.csit321g1.ana.aura.model.ProjectFile;

import com.csit321g1.ana.aura.repository.ProjectFileRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.net.URI;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;

@Service
@Transactional
public class ProjectFileService {

    public static final long MAX_FILE_SIZE =
            5L * 1024 * 1024;

    private static final Set<String> ALLOWED_EXTENSIONS =
            Set.of(
                    "pdf",
                    "doc",
                    "docx",
                    "xls",
                    "xlsx",
                    "ppt",
                    "pptx",
                    "txt",
                    "csv",
                    "png",
                    "jpg",
                    "jpeg"
            );

    private final ProjectFileRepository files;
    private final AccessService access;
    private final NotificationService notifications;

    public ProjectFileService(
            ProjectFileRepository files,
            AccessService access,
            NotificationService notifications
    ) {
        this.files = files;
        this.access = access;
        this.notifications = notifications;
    }

    // ==========================================
    // DOWNLOAD RESPONSE
    // ==========================================

    public record DownloadResponse(
            String filename,
            byte[] content
    ) {
    }

    // ==========================================
    // LIST PROJECT DOCUMENTS
    // ==========================================

    @Transactional(readOnly = true)
    public List<FileResponse> list(
            Long userId,
            Long projectId
    ) {

        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

        return files
                .findByProject_IdAndArchivedFalseOrderByCreatedAtDescIdDesc(
                        projectId
                )
                .stream()
                .map(file -> toResponse(ctx, file))
                .toList();
    }

    // ==========================================
    // GET DOCUMENT METADATA
    // ==========================================

    @Transactional(readOnly = true)
    public FileResponse get(
            Long userId,
            Long projectId,
            Long fileId
    ) {

        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

        ProjectFile file =
                requireFile(projectId, fileId);

        return toResponse(ctx, file);
    }

    // ==========================================
    // CREATE LINK OR REFERENCE
    // ==========================================

    public FileResponse addLink(
            Long userId,
            Long projectId,
            LinkRequest request
    ) {

        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

        if (request.kind() != FileKind.LINK
                && request.kind() != FileKind.REFERENCE) {

            throw new BadRequestException(
                    "Use the upload endpoint for files."
            );
        }

        String name =
                validateName(request.name());

        String url =
                validateUrl(request.url());

        ProjectComponent component =
                resolveComponent(
                        projectId,
                        request.componentId()
                );

        if (files.existsByProject_IdAndKindAndUrlAndArchivedFalse(
                projectId,
                request.kind(),
                url
        )) {

            throw new BadRequestException(
                    "This link already exists in the project."
            );
        }

        ProjectFile file = new ProjectFile();

        file.setProject(ctx.project());
        file.setComponent(component);
        file.setKind(request.kind());
        file.setName(name);
        file.setUrl(url);
        file.setAddedBy(ctx.user());

        file = files.saveAndFlush(file);
        notifications.notifyProject(
                ctx.project(),
                ctx.user(),
                "DOCUMENT_ADDED",
                ctx.user().getFullName()
                        + " added a document: "
                        + file.getName(),
                "RESOURCE",
                file.getId()
        );

        return toResponse(ctx, file);
    }

    // ==========================================
    // UPLOAD ACTUAL FILE CONTENT
    // ==========================================

    public FileResponse upload(
            Long userId,
            Long projectId,
            String name,
            Long componentId,
            MultipartFile upload
    ) {

        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

        if (upload == null || upload.isEmpty()) {

            throw new BadRequestException(
                    "Select a non-empty file to upload."
            );
        }

        if (upload.getSize() > MAX_FILE_SIZE) {

            throw new BadRequestException(
                    "Files cannot exceed 5 MB."
            );
        }

        String originalFilename =
                validateFilename(
                        upload.getOriginalFilename()
                );

        String extension =
                getExtension(originalFilename);

        if (!ALLOWED_EXTENSIONS.contains(extension)) {

            throw new BadRequestException(
                    "This file type is not supported."
            );
        }

        String displayName =
                name == null || name.isBlank()
                        ? originalFilename
                        : validateName(name);

        ProjectComponent component =
                resolveComponent(
                        projectId,
                        componentId
                );

        byte[] content;

        try {

            content = upload.getBytes();

        } catch (IOException exception) {

            throw new BadRequestException(
                    "The selected file could not be read."
            );
        }

        if (content.length == 0
                || content.length > MAX_FILE_SIZE) {

            throw new BadRequestException(
                    "Invalid file size."
            );
        }

        ProjectFile file = new ProjectFile();

        file.setProject(ctx.project());
        file.setComponent(component);
        file.setKind(FileKind.FILE);

        file.setName(displayName);
        file.setOriginalFilename(originalFilename);

        // Do not trust the browser-supplied MIME type.
        file.setContentType(
                contentTypeFor(extension)
        );

        file.setSizeBytes((long) content.length);
        file.setContent(content);
        file.setAddedBy(ctx.user());

        file = files.saveAndFlush(file);
        notifications.notifyProject(
                ctx.project(),
                ctx.user(),
                "DOCUMENT_UPLOADED",
                ctx.user().getFullName()
                        + " uploaded a file: "
                        + file.getName(),
                "RESOURCE",
                file.getId()
        );

        return toResponse(ctx, file);
    }

    // ==========================================
    // UPDATE DOCUMENT METADATA
    // ==========================================

    public FileResponse update(
            Long userId,
            Long projectId,
            Long fileId,
            FileUpdateRequest request
    ) {

        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

        ProjectFile file =
                requireFile(projectId, fileId);

        requireModificationPermission(ctx, file);

        String name =
                validateName(request.name());

        Long existingComponentId =
                file.getComponent() == null
                        ? null
                        : file.getComponent().getId();

        ProjectComponent component =
                Objects.equals(
                        existingComponentId,
                        request.componentId()
                )
                        ? file.getComponent()
                        : resolveComponent(
                                projectId,
                                request.componentId()
                        );

        if (file.getKind() == FileKind.FILE) {

            if (request.url() != null
                    && !request.url().isBlank()) {

                throw new BadRequestException(
                        "Uploaded files cannot be converted "
                        + "into external links."
                );
            }

        } else {

            String url =
                    validateUrl(request.url());

            if (files
                    .existsByProject_IdAndKindAndUrlAndArchivedFalseAndIdNot(
                            projectId,
                            file.getKind(),
                            url,
                            fileId
                    )) {

                throw new BadRequestException(
                        "This link already exists in the project."
                );
            }

            file.setUrl(url);
        }

        file.setName(name);
        file.setComponent(component);

        file = files.saveAndFlush(file);
        notifications.notifyProject(
                ctx.project(),
                ctx.user(),
                "DOCUMENT_UPDATED",
                ctx.user().getFullName()
                        + " updated a document: "
                        + file.getName(),
                "RESOURCE",
                file.getId()
        );

        return toResponse(ctx, file);
    }

    // ==========================================
    // DOWNLOAD STORED FILE
    // ==========================================

    @Transactional(readOnly = true)
    public DownloadResponse download(
            Long userId,
            Long projectId,
            Long fileId
    ) {

        access.require(projectId, userId);

        ProjectFile file =
                requireFile(projectId, fileId);

        if (file.getKind() != FileKind.FILE) {

            throw new BadRequestException(
                    "This document is an external link."
            );
        }

        if (file.getContent() == null
                || file.getContent().length == 0) {

            throw new NotFoundException(
                    "File content is unavailable."
            );
        }

        String filename =
                validateFilename(
                        file.getOriginalFilename()
                );

        return new DownloadResponse(
                filename,
                file.getContent()
        );
    }

    // ==========================================
    // ARCHIVE DOCUMENT
    // ==========================================

    public void delete(
            Long userId,
            Long projectId,
            Long fileId
    ) {

        AccessService.ProjectAccess ctx =
                access.require(projectId, userId);

        ProjectFile file =
                requireFile(projectId, fileId);

        requireModificationPermission(ctx, file);

        // Preserve the historical document record.
        // Do not modify any formal submission.

        file.setArchived(true);

        files.saveAndFlush(file);

        notifications.notifyProject(
                ctx.project(),
                ctx.user(),
                "DOCUMENT_REMOVED",
                ctx.user().getFullName()
                        + " removed a document: "
                        + file.getName()
        );
    }

    // ==========================================
    // PROJECT-SCOPED DOCUMENT LOOKUP
    // ==========================================

    private ProjectFile requireFile(
            Long projectId,
            Long fileId
    ) {

        return files
                .findByIdAndProject_IdAndArchivedFalse(
                        fileId,
                        projectId
                )
                .orElseThrow(() ->
                        new NotFoundException(
                                "Document not found "
                                + "in this project."
                        )
                );
    }

    // ==========================================
    // SECTION ASSOCIATION
    // ==========================================

    private ProjectComponent resolveComponent(
            Long projectId,
            Long componentId
    ) {

        if (componentId == null) {
            return null;
        }

        return access.component(
                projectId,
                componentId
        );
    }

    // ==========================================
    // DOCUMENT PERMISSIONS
    // ==========================================

    private boolean canModify(
            AccessService.ProjectAccess ctx,
            ProjectFile file
    ) {

        return ctx.isOwner()
                || (
                    file.getAddedBy() != null
                    && Objects.equals(
                            file.getAddedBy().getId(),
                            ctx.user().getId()
                    )
                );
    }

    private void requireModificationPermission(
            AccessService.ProjectAccess ctx,
            ProjectFile file
    ) {

        if (!canModify(ctx, file)) {

            throw new ForbiddenException(
                    "Only the uploader or project owner "
                    + "can modify this document."
            );
        }
    }

    // ==========================================
    // DOCUMENT NAME VALIDATION
    // ==========================================

    private String validateName(String value) {

        if (value == null || value.isBlank()) {

            throw new BadRequestException(
                    "Document name is required."
            );
        }

        String name = value.trim();

        if (name.length() > 255) {

            throw new BadRequestException(
                    "Document names cannot exceed "
                    + "255 characters."
            );
        }

        if (name.chars().anyMatch(
                Character::isISOControl
        )) {

            throw new BadRequestException(
                    "Document name contains invalid characters."
            );
        }

        return name;
    }

    // ==========================================
    // SAFE FILENAME VALIDATION
    // ==========================================

    private String validateFilename(String value) {

        if (value == null || value.isBlank()) {

            throw new BadRequestException(
                    "Invalid filename."
            );
        }

        String filename =
                value.replace('\\', '/');

        filename =
                filename.substring(
                        filename.lastIndexOf('/') + 1
                );

        filename = validateName(filename);

        if (filename.equals(".")
                || filename.equals("..")) {

            throw new BadRequestException(
                    "Invalid filename."
            );
        }

        return filename;
    }

    // ==========================================
    // SAFE EXTERNAL URL VALIDATION
    // ==========================================

    private String validateUrl(String value) {

        if (value == null || value.isBlank()) {

            throw new BadRequestException(
                    "A document URL is required."
            );
        }

        String url = value.trim();

        if (url.length() > 2048) {

            throw new BadRequestException(
                    "The URL cannot exceed 2048 characters."
            );
        }

        try {

            URI uri = URI.create(url);

            String scheme = uri.getScheme();

            boolean validScheme =
                    "https".equalsIgnoreCase(scheme)
                    || "http".equalsIgnoreCase(scheme);

            if (!validScheme
                    || uri.getHost() == null
                    || uri.getUserInfo() != null) {

                throw new BadRequestException(
                        "Enter a valid HTTP or HTTPS URL."
                );
            }

            return uri.normalize().toASCIIString();

        } catch (IllegalArgumentException exception) {

            throw new BadRequestException(
                    "Enter a valid HTTP or HTTPS URL."
            );
        }
    }

    // ==========================================
    // FILE EXTENSION
    // ==========================================

    private String getExtension(String filename) {

        int index = filename.lastIndexOf('.');

        if (index <= 0
                || index == filename.length() - 1) {

            return "";
        }

        return filename
                .substring(index + 1)
                .toLowerCase(Locale.ROOT);
    }

    // ==========================================
    // FILE CONTENT TYPE
    // ==========================================

    private String contentTypeFor(String extension) {

        return switch (extension) {

            case "pdf" ->
                    "application/pdf";

            case "doc" ->
                    "application/msword";

            case "docx" ->
                    "application/vnd.openxmlformats-officedocument"
                    + ".wordprocessingml.document";

            case "xls" ->
                    "application/vnd.ms-excel";

            case "xlsx" ->
                    "application/vnd.openxmlformats-officedocument"
                    + ".spreadsheetml.sheet";

            case "ppt" ->
                    "application/vnd.ms-powerpoint";

            case "pptx" ->
                    "application/vnd.openxmlformats-officedocument"
                    + ".presentationml.presentation";

            case "txt" ->
                    "text/plain";

            case "csv" ->
                    "text/csv";

            case "png" ->
                    "image/png";

            case "jpg", "jpeg" ->
                    "image/jpeg";

            default ->
                    "application/octet-stream";
        };
    }

    // ==========================================
    // RESPONSE MAPPING
    // ==========================================

    private FileResponse toResponse(
            AccessService.ProjectAccess ctx,
            ProjectFile file
    ) {

        boolean canModify =
                canModify(ctx, file);

        return new FileResponse(

                file.getId(),

                file.getProject().getId(),

                file.getComponent() == null
                        ? null
                        : file.getComponent().getId(),

                file.getKind(),

                file.getName(),

                file.getUrl(),

                file.getOriginalFilename(),

                file.getContentType(),

                file.getSizeBytes(),

                file.getAddedBy() == null
                        ? null
                        : file.getAddedBy().getId(),

                file.getAddedBy() == null
                        ? null
                        : file.getAddedBy().getFullName(),

                file.getCreatedAt(),

                file.getUpdatedAt(),

                canModify,

                canModify
        );
    }
}