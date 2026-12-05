# AURA simplification — phase 1
- Student sidebar: Overview, Project Sections, Next Actions, Team Members, Project Settings (permission gated).
- Instructor sidebar: Overview, Review Queue, Project Sections, Revision Tasks, Team Members.
- Existing deep routes remain available, including section feedback, clarification, resources and history.
- New submissions require HTTP(S) document URLs on frontend and backend. Existing legacy records remain readable. No file upload introduced.
- Submission reference column length now matches existing 500-character validation. Hibernate update is configured; verify schema on a backup database before production use.
- Existing section workspace, team membership, permissions and workflow services retained.
- Validation: five direct Node assertions and JS syntax checks passed. Full Vitest/build and Spring Boot tests not run (dependencies not installed in this environment). Existing tests using plain-text submission references may require updating to URLs.
- Next phase: verify end-to-end workflow with real student/adviser accounts; consolidate section panels and remove duplicate dashboard shortcuts only after testing.
