
package com.csit321g1.ana.aura.controller;

import com.csit321g1.ana.aura.service.AssistantService;
import com.csit321g1.ana.aura.service.AssistantService.SuggestionResponse;
import com.csit321g1.ana.aura.service.AssistantService.NextActionsResponse;

import org.springframework.security.core.annotation.AuthenticationPrincipal;

import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/projects/{projectId}/assistant")
public class AssistantController {

    private final AssistantService service;

    public AssistantController(
            AssistantService service
    ) {
        this.service = service;
    }

    @PostMapping("/{mode}")
    public SuggestionResponse ask(

            @AuthenticationPrincipal(
                    expression = "T(java.lang.Long).valueOf(#this)"
            )
            Long userId,

            @PathVariable Long projectId,

            @PathVariable String mode,

            @RequestParam(
                    name = "componentId",
                    required = false
            )
            Long componentId

    ) {

        return service.ask(
                userId,
                projectId,
                mode,
                componentId
        );
    }

    @PostMapping("/feedback/{feedbackId}/next-actions")
    public NextActionsResponse suggestNextActions(

            @AuthenticationPrincipal(
                    expression = "T(java.lang.Long).valueOf(#this)"
            )
            Long userId,

            @PathVariable Long projectId,

            @PathVariable Long feedbackId

    ) {

        return service.suggestNextActions(
                userId,
                projectId,
                feedbackId
        );
    }

    @PatchMapping("/suggestions/{id}")
    public SuggestionResponse review(

            @AuthenticationPrincipal(
                    expression = "T(java.lang.Long).valueOf(#this)"
            )
            Long userId,

            @PathVariable Long projectId,

            @PathVariable Long id,

            @RequestBody Map<String, String> body

    ) {

        return service.review(
                userId,
                projectId,
                id,
                body.get("status"),
                body.get("text")
        );
    }
}
