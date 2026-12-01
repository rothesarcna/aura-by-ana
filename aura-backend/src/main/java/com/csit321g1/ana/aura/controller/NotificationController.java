package com.csit321g1.ana.aura.controller;

import com.csit321g1.ana.aura.dto.NotificationDtos.NotificationResponse;

import com.csit321g1.ana.aura.service.AccessService;
import com.csit321g1.ana.aura.service.NotificationService;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import org.springframework.security.core.annotation.AuthenticationPrincipal;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private final NotificationService service;

    private final AccessService access;

    public NotificationController(
            NotificationService service,
            AccessService access
    ) {

        this.service = service;
        this.access = access;
    }

    public record ReadBatchRequest(

            @NotEmpty
            @Size(max = 500)
            List<@NotNull @Positive Long> ids

    ) {
    }

    // ==========================================
    // LIST NOTIFICATIONS
    // ==========================================

    @GetMapping
    public List<NotificationResponse> list(

            @AuthenticationPrincipal(
                    expression =
                            "T(java.lang.Long).valueOf(#this)"
            )
            Long userId

    ) {

        access.requireUser(userId);

        return service.list(userId);
    }

    // ==========================================
    // MARK ONE AS READ
    // ==========================================

    @PatchMapping("/{id}/read")
    public NotificationResponse read(

            @AuthenticationPrincipal(
                    expression =
                            "T(java.lang.Long).valueOf(#this)"
            )
            Long userId,

            @PathVariable("id")
            Long id

    ) {

        access.requireUser(userId);

        return service.markRead(
                userId,
                id
        );
    }

    // ==========================================
    // MARK SELECTED NOTIFICATIONS AS READ
    // ==========================================

    @PatchMapping("/read-batch")
    public List<NotificationResponse> readBatch(

            @AuthenticationPrincipal(
                    expression =
                            "T(java.lang.Long).valueOf(#this)"
            )
            Long userId,

            @Valid
            @RequestBody
            ReadBatchRequest request

    ) {

        access.requireUser(userId);

        return service.markReadBatch(
                userId,
                request.ids()
        );
    }

    // ==========================================
    // MARK ALL AS READ
    // ==========================================

    @PatchMapping("/read-all")
    public List<NotificationResponse> readAll(

            @AuthenticationPrincipal(
                    expression =
                            "T(java.lang.Long).valueOf(#this)"
            )
            Long userId

    ) {

        access.requireUser(userId);

        return service.markAllRead(userId);
    }
}