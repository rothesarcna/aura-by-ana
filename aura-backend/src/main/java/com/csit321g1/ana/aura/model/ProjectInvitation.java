
package com.csit321g1.ana.aura.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

@Getter
@Setter
@Entity
@Table(
        name = "project_invitations",
        uniqueConstraints = {
                @UniqueConstraint(
                        name = "uk_project_invitation_recipient",
                        columnNames = {
                                "project_id",
                                "recipient_id"
                        }
                )
        }
)
public class ProjectInvitation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id", nullable = false)
    private Project project;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "invited_by_id", nullable = false)
    private User invitedBy;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "recipient_id", nullable = false)
    private User recipient;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private InvitationStatus status = InvitationStatus.PENDING;

    @Column(nullable = false)
    private Instant createdAt;

    private Instant respondedAt;

    @PrePersist
    void onCreate() {

        if (createdAt == null) {
            createdAt = Instant.now();
        }

        if (status == null) {
            status = InvitationStatus.PENDING;
        }
    }

    public void reopen(User sender) {

        invitedBy = sender;
        status = InvitationStatus.PENDING;
        createdAt = Instant.now();
        respondedAt = null;
    }

    public void respond(InvitationStatus decision) {

        status = decision;
        respondedAt = Instant.now();
    }
}
