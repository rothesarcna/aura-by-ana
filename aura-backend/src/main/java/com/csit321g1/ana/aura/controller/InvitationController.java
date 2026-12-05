
package com.csit321g1.ana.aura.controller;

import com.csit321g1.ana.aura.dto.InvitationDtos.InvitationRequest;
import com.csit321g1.ana.aura.dto.InvitationDtos.InvitationResponse;

import com.csit321g1.ana.aura.service.InvitationService;

import jakarta.validation.Valid;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api")
public class InvitationController {

    private final InvitationService invitations;

    public InvitationController(
            InvitationService invitations
    ) {
        this.invitations = invitations;
    }

    // ==========================================
    // SEND INSTRUCTOR INVITATION
    // ==========================================

    @PostMapping("/projects/{projectId}/invitations")
    public InvitationResponse invite(
            @PathVariable Long projectId,
            @Valid @RequestBody InvitationRequest request
    ) {

        return invitations.invite(
                projectId,
                request
        );
    }

    // ==========================================
    // LIST PROJECT INVITATIONS
    // ==========================================

    @GetMapping("/projects/{projectId}/invitations")
    public List<InvitationResponse> listProject(
            @PathVariable Long projectId
    ) {

        return invitations.listProject(
                projectId
        );
    }

    // ==========================================
    // INCOMING INSTRUCTOR INVITATIONS
    // ==========================================

    @GetMapping("/invitations/incoming")
    public List<InvitationResponse> incoming() {

        return invitations.incoming();
    }

    // ==========================================
    // ACCEPT INVITATION
    // ==========================================

    @PostMapping("/invitations/{invitationId}/accept")
    public InvitationResponse accept(
            @PathVariable Long invitationId
    ) {

        return invitations.accept(
                invitationId
        );
    }

    // ==========================================
    // DECLINE INVITATION
    // ==========================================

    @PostMapping("/invitations/{invitationId}/decline")
    public InvitationResponse decline(
            @PathVariable Long invitationId
    ) {

        return invitations.decline(
                invitationId
        );
    }

    // ==========================================
    // CANCEL INVITATION
    // ==========================================

    @PostMapping("/invitations/{invitationId}/cancel")
    public InvitationResponse cancel(
            @PathVariable Long invitationId
    ) {

        return invitations.cancel(
                invitationId
        );
    }
}
