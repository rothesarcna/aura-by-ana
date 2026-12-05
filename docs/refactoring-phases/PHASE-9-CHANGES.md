# Phase 9 — Requirements compliance source audit
Baseline: Phase 8. No branding, database or backend changes.

## Implemented
Shared ProjectRequirementsSummary on student and instructor dashboards restores project-wide outstanding task, unresolved feedback and clarification counts, and a scrollable chronological list of active section and task deadlines. Existing routes and theme styles reused. Single-column dashboard retained.

## Traceability (source inspection, not runtime certification)
| Requirement | Evidence / remaining verification |
|---|---|
| M1 Project management | ProjectService CRUD; ComponentService CRUD/status. Verify shared access and deletion behavior. |
| M2 Feedback | FeedbackService create/revise; projectPermissions.canRecordFeedback. Verify manual entry and prior versions. |
| M3 Linked tasks | TaskService feedback validation, due date and priority; Team.jsx assignments/status. Verify multiple tasks and member permissions. |
| M4 History | HistoryService recordRevision and list; FeedbackService revise. Verify previous records remain accessible across cycles. |
| M5 Overview | SectionFlowList, StudentWorkspace, InstructorWorkspace and new ProjectRequirementsSummary. Verify actual counts and navigation. |
| S1 Clarifications | FeedbackService addReply and clarification type; Feedback.jsx question UI. Verify external and registered adviser paths. |
| S2 Submissions | SubmissionService, submissionLifecycle.js and SubmissionPanel. Verify full lifecycle with two revisions. |
| S3 Search | Team.jsx and Feedback.jsx date/status/member filters. Verify component filter coverage and all filter combinations. |
| S4 Reminders | ReminderJob scheduled task/section/clarification reminders; FeedbackService notification calls. Verify scheduler and delivery. |
| S5 Prioritization | Team.jsx urgency sorting, priority and deadline controls; TaskService priority. Verify ordering with real data. |
| N1 AI | AssistantService ask/suggestNextActions/review. Verify configuration, personalization, editable suggestions and accept/reject behavior. |
| N2 Conflicts | Feedback.jsx possibleConflicts display. Verify detection accuracy and clarification workflow. |
| N3 Reports | ProjectReportService generate/list. Verify UI access and report contents. |
| N4 Analytics | AnalyticsService delayed items/member load/progress. Verify UI access and accuracy. |
| N5 Optional instructor | projectPermissions canRecordExternalReview and canReviewAsAdviser. Verify both workflows with separate accounts; external review only by student owner when no registered adviser. |

## Verification limits
No full frontend/backend tests or browser run in this environment. Source evidence is not proof of end-to-end compliance. Validate both adviser modes, role restrictions, history, notification delivery, and MySQL persistence before release.
