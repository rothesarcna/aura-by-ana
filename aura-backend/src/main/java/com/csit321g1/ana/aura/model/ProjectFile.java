package com.csit321g1.ana.aura.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;

@Getter
@Setter
@Entity
@Table(
    name = "project_files",
    indexes = {
        @Index(
            name = "idx_project_files_project",
            columnList = "project_id"
        ),
        @Index(
            name = "idx_project_files_component",
            columnList = "component_id"
        )
    }
)
public class ProjectFile {

    @Id
    @GeneratedValue(
        strategy = GenerationType.IDENTITY
    )
    private Long id;

    @ManyToOne(
        fetch = FetchType.LAZY,
        optional = false
    )
    @JoinColumn(
        name = "project_id",
        nullable = false
    )
    private Project project;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "component_id")
    private ProjectComponent component;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private FileKind kind;

    @Column(nullable = false, length = 255)
    private String name;

    @Column(length = 2048)
    private String url;

    @Column(length = 255)
    private String originalFilename;

    @Column(length = 150)
    private String contentType;

    private Long sizeBytes;

    @JdbcTypeCode(SqlTypes.LONGVARBINARY)
    @Column(length = 5242880)
    private byte[] content;

    @ManyToOne(
        fetch = FetchType.LAZY,
        optional = false
    )
    @JoinColumn(
        name = "added_by_id",
        nullable = false
    )
    private User addedBy;

    @Column(nullable = false)
    private boolean archived = false;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    @Version
    private Long rowVersion;

    @PrePersist
    void onCreate() {

        Instant now = Instant.now();

        if (createdAt == null) {
            createdAt = now;
        }

        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {

        updatedAt = Instant.now();
    }
}