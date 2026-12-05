# Phase 3 — Approval-based project progress

Existing backend already serializes submission and review changes using a section lock, creates feedback from revision decisions, preserves submission versions, links tasks to feedback and members, and blocks resubmission/approval with unfinished active tasks. These paths were inspected, not executed.

Changed project progress to count approved active sections without unfinished tasks, divided by all active sections. Section task progress remains separate. This prevents a project from appearing completed while waiting for approval. Updated overview wording, fake server and relevant progress test expectations. Existing external adviser recording remains supported. No schema change.

Remaining: run full frontend and backend suites; verify actual member permissions and notifications; decide whether every revision must have at least one feedback-linked task (existing workflow allows resubmission with no tasks). No claim of full integration testing.
