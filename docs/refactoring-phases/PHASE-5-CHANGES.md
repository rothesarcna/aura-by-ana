# Phase 5 — Revision gate and verification
Requires at least one active task linked to feedback originating from the latest submission, plus completion of all active section tasks, before resubmission. Implemented in Java service, frontend validator, submission panel, and fake server. Fake server also validates HTTP(S) links. Added frontend regression case.

Seven direct Node validation checks passed. Full Vitest suite unavailable (dependencies missing); Maven wrapper download failed. Existing backend and integration fixtures that resubmit without linked tasks or use non-URL references need updating for the stricter contract. No claim of end-to-end verification. Dashboard redesign and broader UI cleanup remain outstanding. No schema changes.
