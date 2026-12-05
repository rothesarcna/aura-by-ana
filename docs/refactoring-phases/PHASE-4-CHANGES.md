# Phase 4 — Collaboration

Implemented in Team.jsx: task scope controls (All, Assigned to me, Open, Completed), section-scoped counts, reset filters when changing scope, reset scope when changing project or user, normalize assignee ID comparison. Instructor view omits personal task scope. Existing task permissions remain unchanged.

Source audit: AccessService checks authenticated identity and active project membership; TaskService requires student access for mutations and checks assignment/update permissions; MemberService requires registered accounts and prevents removing owners or members with unfinished tasks/active section ownership; InvitationService implements instructor invitation lifecycle; TaskService invokes assignment notifications. These are existing mechanisms, not new implementations or runtime-verified behavior.

Full build and end-to-end tests not run; frontend dependencies absent. Test with two student accounts and one adviser, including invitation acceptance, cross-project denial, assignment notification, member-only updates and filter counts. No backend or schema changes in this phase.
