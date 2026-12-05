# Phase 7 — UI improvements (partial)
- Reusable native dialog with Escape, busy-state close protection, focus restoration, scrollable body and optional drawer styling.
- Section create/edit, resource edit and feedback revision use the dialog. Existing project modal remains.
- Nine student/instructor dashboard cards have bounded scrolling bodies and retain headers/footers. Removed preview truncation in these dashboards. Section records, notifications and instructor inbox lists also have bounded scrolling.
- Grid cards align at start and avoid double margins. No backend changes.
- JSX parser: 51 files, zero syntax diagnostics. No browser or full test suite verification.
- Remaining: task/member editing dialogs, review drawer integration, confirmations, unsaved-change warnings, toast consistency, responsive visual testing and full regression tests. Adaptive card heights may still leave some grid whitespace.
