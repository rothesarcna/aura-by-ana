import Modal from "./Modal";
import { useState } from "react";
import { Link } from "react-router-dom";

import {
  sameSectionId,
  sectionRoute,
} from "../../utils/sectionNavigation";

import { useProject } from "../../context/ProjectContext";

import {
  Card,
  Empty,
  StatusBadge,
  formatDate,
} from "../ui";

import {
  getProjectPermissions,
} from "../../utils/projectPermissions";

import {
  getSubmissionHistory,
  getLatestSubmission,
  getOpenTaskCount,
  getReviewSourceLabel,
  getSubmissionActionLabel,
  validateSubmission,
  validateReview,
} from "../../utils/submissionLifecycle";

/**
 * Opens the current feedback version associated
 * with a particular academic submission.
 *
 * Historical submissions without linked feedback
 * remain readable without displaying a broken link.
 */
function SubmissionFeedbackLink({
  submission,
  component,
  feedback = [],
}) {
  const linkedFeedback = feedback
    .filter(
      (item) =>
        item.archived !== true &&
        item.active !== false &&
        item.status !== "Superseded" &&
        item.type !== "clarification" &&
        sameSectionId(
          item.projectId,
          component.projectId
        ) &&
        sameSectionId(
          item.componentId,
          component.id
        ) &&
        sameSectionId(
          item.sourceSubmissionId,
          submission.id
        )
    )
    .sort(
      (a, b) =>
        (Number(b.version) || 1) -
        (Number(a.version) || 1)
    )[0];

  if (!linkedFeedback) {
    return null;
  }

  return (
    <div className="btn-row">
      <Link
        className="btn ghost small"
        to={sectionRoute(
          `/dashboard/feedback/details?id=${encodeURIComponent(
            linkedFeedback.id
          )}`,
          component.id
        )}
      >
        View revision feedback
      </Link>
    </div>
  );
}

export default function SubmissionPanel({
  component,
  workflowContent,
}) {
  return (
    <SubmissionContent
      key={component?.id || "empty"}
      component={component}
      workflowContent={workflowContent}
    />
  );
}

function SubmissionContent({ component, workflowContent }) {
  const { data, user, actions } = useProject();

  const [submissionOpen, setSubmissionOpen] = useState(false);
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [decision, setDecision] = useState("");
  const [reviewNote, setReviewNote] = useState("");
  const [reviewerName, setReviewerName] = useState(
    () => String(data.project?.adviser || "").trim()
  );
  const [reviewTarget, setReviewTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const permissions = getProjectPermissions(
    user,
    data.project,
    data.members || []
  );

  const submissions = data.submissions || [];
  const tasks = data.tasks || [];
  const feedback = data.feedback || [];

  if (!component) {
    return <Empty text="Select a project section." />;
  }

  const history = getSubmissionHistory(
    submissions,
    component.id
  );

  const latest = getLatestSubmission(
    submissions,
    component.id
  );

  const openTasks = getOpenTaskCount(
    component,
    tasks
  );

  const hasLinkedTask = tasks.some(task => !task.archived && String(task.componentId) === String(component.id) && task.feedbackId != null && feedback.some(item => String(item.id) === String(task.feedbackId) && item.sourceSubmissionId != null && String(item.sourceSubmissionId) === String(latest?.id)));
  const revisionBlocked = component.status === "For Revision" && (openTasks > 0 || !hasLinkedTask);

  const canSubmit =
    permissions.canSubmitComponent(component);

  const allowedDecisions =
    permissions.getAllowedReviewStatuses(component);

  const canReview =
    allowedDecisions.length > 0 && Boolean(latest);

  const inconsistent =
    component.status === "Pending"
      ? Boolean(latest)
      : !latest || latest.status !== component.status;

  async function handleSubmit(event) {
    event.preventDefault();

    if (busy) return;

    setError("");

    const validation = validateSubmission({
      component,
      submissions,
      tasks,
      feedback,
      permissions,
      reference,
      notes,
    });

    if (validation) {
      setError(validation);
      return;
    }

    setBusy(true);

    try {
      const result = await actions.submitWork(
        component.id,
        {
          reference: reference.trim(),
          notes: notes.trim(),
        }
      );

      if (result === null || result === false) {
        setError("Submission could not be saved.");
        return;
      }

      setReference("");
      setNotes("");
      setSubmissionOpen(false);
    } catch (err) {
      setError(
        err?.message || "Unable to submit work."
      );
    } finally {
      setBusy(false);
    }
  }

  const staleReviewDraft =
    reviewTarget !== null &&
    (
      !latest ||
      !sameSectionId(reviewTarget.id, latest.id)
    );

  function captureReviewTarget() {
    if (reviewTarget === null && latest) {
      setReviewTarget({
        id: latest.id,
        version: latest.version,
      });
    }
  }

  function resetReviewDraft() {
    setDecision("");
    setReviewNote("");
    setReviewerName(
      String(data.project?.adviser || "").trim()
    );
    setReviewTarget(null);
    setError("");
  }

  async function handleReview(event) {
    event.preventDefault();

    if (busy) return;

    setError("");

    const externalReviewer = reviewerName.trim();

    const validation = validateReview({
      component,
      submissions,
      tasks,
      permissions,
      status: decision,
      note: reviewNote,
      expectedSubmissionId: reviewTarget?.id ?? null,
      reviewerName: permissions.canRecordExternalReview
        ? externalReviewer
        : null,
    });

    if (validation) {
      setError(validation);
      return;
    }

    setBusy(true);

    try {
      const result = await actions.setApproval(
        component.id,
        decision,
        reviewNote.trim(),
        reviewTarget.id,
        permissions.canRecordExternalReview
          ? externalReviewer
          : null
      );

      if (result === null || result === false) {
        setError("Review decision could not be saved.");
        return;
      }

      resetReviewDraft();
    } catch (err) {
      setError(
        err?.message || "Unable to record review."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div>
            <h3>Submission & Review</h3>

            <p className="muted">
              {component.name}
            </p>
          </div>

          <StatusBadge status={component.status} />
        </div>

        <p className="muted">
          {latest
            ? `Latest submission: Version ${latest.version}`
            : "No submission recorded yet."}
          {" · "}
          {openTasks} unfinished task
          {openTasks !== 1 ? "s" : ""}
        </p>

        {latest && (
          <div className="alert">
            <strong>
              Current submission — Version {latest.version}
            </strong>

            <p className="muted">
              Submitted by {latest.submittedBy || "Unknown user"}
              {latest.submittedAt
                ? ` · ${formatDate(latest.submittedAt)}`
                : ""}
            </p>

            {latest.reference && (
              <div className="btn-row">
                {/^https?:\/\//i.test(latest.reference) ? (
                  <a
                    className="btn ghost small"
                    href={latest.reference}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open latest submission
                  </a>
                ) : (
                  <p style={{ overflowWrap: "anywhere" }}>
                    {latest.reference}
                  </p>
                )}
              </div>
            )}

            {latest.notes && (
              <p
                style={{
                  whiteSpace: "pre-wrap",
                  overflowWrap: "anywhere",
                }}
              >
                {latest.notes}
              </p>
            )}

          </div>
        )}

        {workflowContent}

        {error && (
          <p
            role="alert"
            style={{ color: "#dc2626" }}
          >
            {error}
          </p>
        )}

        {inconsistent && (
          <p
            role="alert"
            style={{ color: "#b45309" }}
          >
            The section status and submission history
            are inconsistent. Existing records require
            reconciliation before continuing.
          </p>
        )}

        {component.status === "Approved" && (
          <p className="muted">
            This section has been approved. No further
            submissions or review decisions are available.
          </p>
        )}

        {component.status === "For Revision" &&
          openTasks > 0 && (
            <p className="muted">
              Complete all remaining revision tasks
              before resubmitting.
            </p>
          )}

        {component.status === "For Revision" && !hasLinkedTask && (
          <p className="muted">Create at least one revision task from the latest submission feedback before resubmitting.</p>
        )}

        {permissions.hasRegisteredAdviser &&
          !permissions.canReviewAsAdviser && (
            <p className="muted">
              Review decisions must be recorded by
              a registered project adviser.
            </p>
          )}

        {permissions.canSubmitWork && ["Pending", "For Revision"].includes(component.status) && (
          <button type="button" className="btn" disabled={!canSubmit || inconsistent || revisionBlocked || busy} onClick={() => { setError(""); setSubmissionOpen(true); }}>
            {component.status === "For Revision" ? "Resubmit revised work" : "Submit document link"}
          </button>
        )}
        {submissionOpen && canSubmit && !inconsistent && (
          <Modal title={component.status === "For Revision" ? "Resubmit revised work" : "Submit document link"} busy={busy} onClose={() => setSubmissionOpen(false)}>
          {error && <p role="alert" className="danger">{error}</p>}
          <form onSubmit={handleSubmit}>
            <div className="field">
              <label
                htmlFor={`reference-${component.id}`}
              >
                Document link
              </label>

              <input
                id={`reference-${component.id}`}
                type="url"
                value={reference}
                onChange={(event) =>
                  setReference(event.target.value)
                }
                placeholder="https://docs.google.com/..."
                maxLength={500}
                required
                disabled={busy}
              />
              <small className="muted">Give your instructor access. Use a separate version link or snapshot for each revision.</small>
            </div>

            <div className="field">
              <label
                htmlFor={`notes-${component.id}`}
              >
                Submission notes
              </label>

              <textarea
                id={`notes-${component.id}`}
                value={notes}
                onChange={(event) =>
                  setNotes(event.target.value)
                }
                placeholder="Describe the submitted work or changes made."
                maxLength={2000}
                rows={3}
                disabled={busy}
              />
            </div>

            <div className="btn-row">
              <button
                type="submit"
                className="btn"
                disabled={busy || !reference.trim() || revisionBlocked}
              >
                {busy
                  ? "Saving..."
                  : getSubmissionActionLabel(component)}
              </button>
            </div>
          </form>
          </Modal>
        )}

        {canReview && !inconsistent && (
          <form onSubmit={handleReview}>
            <h4>
              {permissions.canReviewAsAdviser
                ? "Review submission"
                : "Record external adviser decision"}
            </h4>

            {permissions.canRecordExternalReview && (
              <p className="muted">
                Record only decisions actually
                communicated by your external adviser.
                This is not a verified adviser approval
                performed through an adviser account.
              </p>
            )}

            <p className="muted">
              Reviewing submission version{" "}
              {reviewTarget?.version ?? latest.version}
            </p>

            {staleReviewDraft && (
              <div className="alert" role="alert">
                <strong>
                  A newer submission is available.
                </strong>

                <p>
                  Your current review draft belongs
                  to an older submission. Inspect the
                  latest version before recording
                  another decision.
                </p>

                <button
                  type="button"
                  className="btn ghost small"
                  onClick={resetReviewDraft}
                  disabled={busy}
                >
                  Reset review draft
                </button>
              </div>
            )}

            {permissions.canRecordExternalReview && (
              <div className="field">
                <label
                  htmlFor={`reviewer-name-${component.id}`}
                >
                  External adviser name
                </label>

                <input
                  id={`reviewer-name-${component.id}`}
                  value={reviewerName}
                  onChange={(event) => {
                    captureReviewTarget();
                    setReviewerName(event.target.value);
                  }}
                  placeholder="Enter the adviser's full name"
                  maxLength={150}
                  required
                  disabled={busy || staleReviewDraft}
                />

                <small className="muted">
                  Enter the actual adviser who
                  communicated this decision.
                </small>
              </div>
            )}

            <div className="field">
              <label
                htmlFor={`decision-${component.id}`}
              >
                Review decision
              </label>

              <select
                id={`decision-${component.id}`}
                value={decision}
                onChange={(event) => {
                  captureReviewTarget();
                  setDecision(event.target.value);
                }}
                required
                disabled={busy || staleReviewDraft}
              >
                <option value="">
                  Select a decision
                </option>

                {allowedDecisions.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label
                htmlFor={`review-note-${component.id}`}
              >
                Review notes
              </label>

              <textarea
                id={`review-note-${component.id}`}
                value={reviewNote}
                onChange={(event) => {
                  captureReviewTarget();
                  setReviewNote(event.target.value);
                }}
                placeholder="Document the decision or required revisions."
                maxLength={1000}
                rows={4}
                required={
                  permissions.canRecordExternalReview ||
                  decision === "For Revision"
                }
                disabled={busy || staleReviewDraft}
              />
            </div>

            {openTasks > 0 && (
              <p className="muted">
                Approval becomes available after all
                unfinished tasks are completed.
              </p>
            )}

            <div className="btn-row">
              <button
                type="submit"
                className="btn"
                disabled={
                  busy ||
                  !decision ||
                  !reviewTarget ||
                  staleReviewDraft ||
                  (
                    permissions.canRecordExternalReview &&
                    !reviewerName.trim()
                  )
                }
              >
                {busy
                  ? "Saving..."
                  : "Save review decision"}
              </button>
            </div>
          </form>
        )}
      </Card>

      <details className="sx-submission-history">
        <summary>Submission History ({history.length})</summary>

        <p className="muted">
          Every formal submission creates a separate
          version. Previous versions remain available.
        </p>

        {history.length === 0 ? (
          <Empty text="No submission history yet." />
        ) : (
          history.map((submission, index) => (
            <article
              key={submission.id}
              style={{
                padding: "16px 0",
                borderTop:
                  "1px solid var(--border, #e5e7eb)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <strong>
                  Version {submission.version}
                  {index === 0 ? " · Latest" : ""}
                </strong>

                <StatusBadge
                  status={submission.status}
                />
              </div>

              <p className="muted">
                Submitted by{" "}
                {submission.submittedBy ||
                  "Unknown user"}
                {" · "}
                {submission.submittedAt
                  ? formatDate(submission.submittedAt)
                  : "Date unavailable"}
              </p>

              {submission.reference && (
                <p style={{ overflowWrap: "anywhere" }}>
                  {/^https?:\/\//i.test(
                    submission.reference
                  ) ? (
                    <a
                      href={submission.reference}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open submitted document
                    </a>
                  ) : (
                    submission.reference
                  )}
                </p>
              )}

              {submission.notes && (
                <p
                  style={{
                    whiteSpace: "pre-wrap",
                    overflowWrap: "anywhere",
                  }}
                >
                  {submission.notes}
                </p>
              )}

              {submission.reviewSource && (
                <div>
                  <strong>
                    {getReviewSourceLabel(
                      submission.reviewSource
                    )}
                  </strong>

                  <p className="muted">
                    {submission.reviewSource ===
                    "EXTERNAL_ADVISER"
                      ? "Recorded by: "
                      : "Reviewed by: "}

                    {submission.reviewSource ===
                    "EXTERNAL_ADVISER"
                      ? submission.reviewedBy ||
                        "Unknown user"
                      : submission.reviewerName ||
                        submission.reviewedBy ||
                        "Unknown reviewer"}
                  </p>

                  {submission.reviewSource ===
                    "EXTERNAL_ADVISER" && (
                    <p className="muted">
                      External reviewer:{" "}
                      {submission.reviewerName ||
                        "Not recorded"}
                    </p>
                  )}

                  {submission.reviewedAt && (
                    <p className="muted">
                      {formatDate(
                        submission.reviewedAt
                      )}
                    </p>
                  )}

                  {submission.reviewNotes && (
                    <p
                      style={{
                        whiteSpace: "pre-wrap",
                        overflowWrap: "anywhere",
                      }}
                    >
                      {submission.reviewNotes}
                    </p>
                  )}
                </div>
              )}

              <SubmissionFeedbackLink
                submission={submission}
                component={component}
                feedback={feedback}
              />
            </article>
          ))
        )}
      </details>
    </>
  );
}