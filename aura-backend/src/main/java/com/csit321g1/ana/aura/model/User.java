package com.csit321g1.ana.aura.model;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

@Getter
@Setter
@Entity
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String role = "student";

    @Column(nullable = false)
    private String fullName;

    @Column(nullable = false, unique = true)
    private String studentId;

    @Column(nullable = false, unique = true)
    private String email;

    private String course;

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @Column(nullable = false)
    private String password;

    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    private Instant passwordChangedAt;

    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    @Column(name = "email_verified_at")
    private Instant emailVerifiedAt;

    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    public boolean isEmailVerified() {
        return emailVerifiedAt != null;
    }
}