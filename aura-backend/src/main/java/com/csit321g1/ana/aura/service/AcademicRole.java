
package com.csit321g1.ana.aura.service;

import com.csit321g1.ana.aura.exception.BadRequestException;

import java.util.List;
import java.util.Locale;
import java.util.Set;

public final class AcademicRole {

    public static final String DEFAULT_ROLE =
            "Member";

    public static final String OWNER_ROLE =
            "Team Leader";

    public static final int MAX_LENGTH = 100;

    // ==========================================
    // STANDARD ACADEMIC ROLES
    // ==========================================

    private static final List<String> STANDARD_ROLES =
            List.of(
                "Team Leader",
                "Project Manager",
                "Researcher",
                "Programmer",
                "Developer",
                "UI/UX Designer",
                "Designer",
                "Documenter",
                "Quality Assurance",
                "Tester",
                "Data Analyst",
                "Business Analyst",
                "Presenter",
                "Member"
            );

    // ==========================================
    // RESERVED SYSTEM PERMISSION LABELS
    // ==========================================

    private static final Set<String> RESERVED_ROLES =
            Set.of(
                "owner",
                "project owner",
                "admin",
                "administrator",
                "system administrator",
                "super admin",
                "superadmin",
                "root",
                "adviser",
                "advisor",
                "instructor",
                "professor",
                "role_admin",
                "role_owner",
                "role_adviser",
                "role_user"
            );

    private AcademicRole() {
        // Utility class.
    }

    // ==========================================
    // ROLE VALIDATION FOR NEW MEMBERS
    // ==========================================

    public static String forCreation(
            String value
    ) {

        String role = normalize(value);

        return role == null
                ? DEFAULT_ROLE
                : role;
    }

    // ==========================================
    // ROLE VALIDATION FOR EXISTING MEMBERS
    // ==========================================

    public static String forUpdate(
            String value,
            String existingRole
    ) {

        // Missing field means preserve
        // the existing academic role.
        if (value == null) {
            return existingRole;
        }

        String role = normalize(value);

        return role == null
                ? DEFAULT_ROLE
                : role;
    }

    // ==========================================
    // NORMALIZE AND VALIDATE ROLE
    // ==========================================

    public static String normalize(
            String value
    ) {

        if (value == null) {
            return null;
        }

        // Reject control characters that could
        // produce misleading role labels.
        if (value.codePoints()
                .anyMatch(codePoint ->
                    Character.isISOControl(codePoint)
                )) {

            throw new BadRequestException(
                    "Academic roles cannot contain "
                    + "control characters."
            );
        }

        String role = value.strip()
                .replaceAll("(?U)\\s+", " ");

        if (role.isBlank()) {
            return null;
        }

        if (role.length() > MAX_LENGTH) {

            throw new BadRequestException(
                    "Academic roles must not exceed "
                    + MAX_LENGTH
                    + " characters."
            );
        }

        String key =
                role.toLowerCase(Locale.ROOT);

        // Academic roles must not impersonate
        // system-level permission labels.
        if (RESERVED_ROLES.contains(key)) {

            throw new BadRequestException(
                    "This role is reserved for "
                    + "system permissions. Choose "
                    + "an academic team role instead."
            );
        }

        // Standardize predefined role names.
        for (String standard : STANDARD_ROLES) {

            if (standard.equalsIgnoreCase(role)) {
                return standard;
            }
        }

        // Allow valid custom academic roles.
        return role;
    }

    // ==========================================
    // AVAILABLE STANDARD ROLES
    // ==========================================

    public static List<String> standardRoles() {

        return STANDARD_ROLES;
    }
}
