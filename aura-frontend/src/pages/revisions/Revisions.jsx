import { getReviewRecordIssue } from "../../utils/submissionLifecycle";
import { getSectionWorkflow } from "../../utils/sectionWorkflow";

import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import "./Revisions.css";

import { useProject } from "../../context/ProjectContext";

import {
  Card,
  Empty,
  StatusBadge,
  formatDate,
} from "../../components/ui";

import {
  getProjectPermissions,
} from "../../utils/projectPermissions";

import {
  sectionRoute,
  sectionDetailsRoute,
} from "../../utils/sectionNavigation";

const REVIEW_STATUSES = [
  "Submitted",
  "Under Review",
  "Resubmitted",
];

const VIEW_STATUS = {
  "awaiting-review": "Awaiting Review",
  pending: "Pending",
  submitted: "Submitted",
  "under-review": "Under Review",
  "for-revision": "For Revision",
  resubmitted: "Resubmitted",
  approved: "Approved",
};

const STATUS_ORDER = {
  "For Revision": 0,
  Resubmitted: 1,
  Submitted: 2,
  "Under Review": 3,
  Pending: 4,
  Approved: 5,
};

const sameId = (a, b) =>
  a != null &&
  b != null &&
  String(a) === String(b);

function usePermissions() {
  const context = useProject();

  return (
    context.permissions ||
    getProjectPermissions(
      context.user,
      context.selectedProject ||
        context.data?.project,
      context.data?.members || []
    )
  );
}

function SubmissionCard({ revision }) {
  const navigate = useNavigate();
  const { data } = useProject();
  const permissions = usePermissions();

  const componentId =
    revision.componentId || revision.id;

  const component = (data.components || []).find(
    (item) =>
      item.archived !== true &&
      sameId(item.id, componentId)
  );

  const tasks = (data.tasks || []).filter(
    (task) =>
      task.archived !== true &&
      sameId(task.componentId, componentId)
  );

  const submissions = (data.submissions || [])
    .filter((submission) =>
      sameId(submission.componentId, componentId)
    )
    .sort(
      (a, b) =>
        (Number(b.version) || 0) -
        (Number(a.version) || 0)
    );

  const latest = submissions[0] || null;

  const completed = tasks.filter(
    (task) => task.status === "Done"
  ).length;

  const unfinished = tasks.length - completed;

  if (!component) return null;

  const status =
    component.status || revision.status;


  const approvalConflict =
    component.approvalConflict ||
    revision.approvalConflict;

  const workflow = getSectionWorkflow(
    {
      ...component,
      status,
      approvalConflict,
    },
    permissions,
    data.feedback || [],
    data
  );

  const guidance = {
    message: workflow.description,
    label: workflow.action,
  };

  const detailsUrl =
    sectionDetailsRoute(componentId) +
    "&panel=" +
    encodeURIComponent(workflow.panel);

  return (
    <article
      className="submission-clickable-card"
      aria-label={component.name}
      onClick={(event) => {
        if (
          event.defaultPrevented ||
          event.target.closest(
            "a, button, input, select, textarea, label, [role='button']"
          )
        ) {
          return;
        }

        if (window.getSelection()?.toString()) {
          return;
        }

        navigate(detailsUrl);
      }}
    >
    <Card
      title={
        <Link
          className="submission-section-link"
          to={detailsUrl}
          title="Open full project section"
        >
          {component.name}
          <span aria-hidden="true"> â†—</span>
        </Link>
      }
      action={<StatusBadge status={status} />}
    >
      <div className="submission-card-content">


        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "8px 20px",
          }}
        >
          <small className="muted">
            {latest
              ? `Latest submission: Version ${latest.version}`
              : "No submission yet"}
          </small>

          {component.due && (
            <small className="muted">
              Deadline: {formatDate(component.due)}
            </small>
          )}

          {latest?.submittedAt && (
            <small className="muted">
              Submitted:{" "}
              {formatDate(latest.submittedAt)}
            </small>
          )}
        </div>

        {status === "For Revision" && tasks.length > 0 && (
          <small className="muted">
            {completed} of {tasks.length} revision tasks completed
          </small>
        )}

        {approvalConflict && (
          <div
            className="alert error"
            role="status"
          >
            This approved section contains unfinished
            tasks.
          </div>
        )}

        {!approvalConflict && (
          <p
            className="muted"
            style={{ margin: 0 }}
          >
            {guidance.message}
          </p>
        )}

        <div
          className="btn-row submission-card-actions"
        >
          <Link
            className="btn small submission-open-link"
            to={detailsUrl}
          >
            {guidance.label}
          </Link>

          {unfinished > 0 &&
            status !== "Approved" && (
              <Link
                className="btn ghost small"
                to={sectionRoute(
                  "/dashboard/team/tasks",
                  componentId
                )}
              >
                {permissions.isAdviser
                  ? "View revision tasks"
                  : "View next actions"}
              </Link>
            )}


        </div>
      </div>
    </Card>
    </article>
  );
}

export default function Revisions({ view }) {
  const {
    data,
    error,
    selectedProject,
  } = useProject();

  const permissions = usePermissions();

  const revisions = (data.revisions || []).filter((revision) =>
    (data.components || []).some(
      (component) =>
        sameId(component.id, revision.componentId || revision.id) &&
        component.archived !== true &&
        component.active !== false
    )
  );

  const [search, setSearch] = useState("");

  const [status, setStatus] = useState(
    view === "pending" ? "" : VIEW_STATUS[view] || ""
  );

  useEffect(() => {
    setStatus(
      view === "pending" ? "" : VIEW_STATUS[view] || ""
    );
    setSearch("");
  }, [view]);

  const searchTerm = search.trim().toLowerCase();

  const projectId =
    selectedProject?.id || data.project?.id;

  const items = revisions
    .filter((revision) => {
      const component = (data.components || []).find(
        (item) =>
          sameId(
            item.id,
            revision.componentId || revision.id
          )
      );

      return (
        component &&
        component.archived !== true &&
        (!status ||
          (status === "Awaiting Review"
            ? REVIEW_STATUSES.includes(revision.status)
            : revision.status === status)) &&
        (!searchTerm ||
          [component.name, component.description]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(searchTerm))
      );
    })
    .sort((a, b) => {
      return (
        (STATUS_ORDER[a.status] ?? 99) -
        (STATUS_ORDER[b.status] ?? 99)
      );
    });

  const reviewCandidates = revisions.filter(
    (revision) => REVIEW_STATUSES.includes(revision.status)
  );
  const awaitingReview = reviewCandidates.filter((revision) => {
    const component = (data.components || []).find(item => sameId(item.id, revision.componentId || revision.id));
    return component && !getReviewRecordIssue(component, data.submissions || []);
  }).length;
  const reviewIssues = reviewCandidates.length - awaitingReview;

  const forRevision = revisions.filter(
    (revision) =>
      revision.status === "For Revision"
  ).length;

  const approved = revisions.filter(
    (revision) =>
      revision.status === "Approved"
  ).length;

  if (!permissions.canAccess) {
    return (
      <Card>
        <Empty text="Select an accessible project to view its revisions." />
      </Card>
    );
  }

  return (
    <>
      {error && (
        <div
          className="alert error full"
          role="alert"
        >
          {error}
        </div>
      )}

      <div className="grid-3">
        <Card title="Awaiting review">
          <div className="big-number">
            {awaitingReview}
          </div>
          <small className="muted">
            Submitted, under review and resubmitted
            {reviewIssues > 0 && ` (${reviewIssues} record issue${reviewIssues === 1 ? "" : "s"})`}
          </small>
        </Card>

        <Card title="Sections for revision">
          <div className="big-number">
            {forRevision}
          </div>
          <small className="muted">
            Required academic changes
          </small>
        </Card>

        <Card title="Approved sections">
          <div className="big-number">
            {approved}/{revisions.length}
          </div>
          <small className="muted">
            Accepted academic work
          </small>
        </Card>
      </div>

      <Card>
        <div
          style={{
            display: "flex",
            alignItems: "flex-end",
            flexWrap: "wrap",
            gap: 14,
          }}
        >
          <label
            style={{
              flex: "1 1 260px",
              minWidth: 0,
            }}
          >
            Search project sections

            <input
              type="search"
              value={search}
              placeholder="Search by section name..."
              onChange={(event) =>
                setSearch(event.target.value)
              }
              style={{ width: "100%" }}
            />
          </label>

          <label
            style={{
              flex: "0 1 220px",
              minWidth: 160,
            }}
          >
            Status

            <select
              value={status}
              onChange={(event) =>
                setStatus(event.target.value)
              }
              style={{ width: "100%" }}
            >
              <option value="">All statuses</option>

              {Object.values(VIEW_STATUS).map(
                (item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                )
              )}
            </select>
          </label>

          {(search || status) && (
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                setSearch("");
                setStatus("");
              }}
            >
              Clear filters
            </button>
          )}
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            marginTop: 16,
          }}
        >
          <small
            className="muted"
            aria-live="polite"
          >
            Showing {items.length} of {revisions.length}
            {" "}project sections
          </small>


        </div>
      </Card>

      {items.length === 0 ? (
        <Card>
          <Empty
            text={
              search || status
                ? "No project sections match your filters."
                : "No project sections available."
            }
          />
        </Card>
      ) : (
        <div className="submission-grid">
          {items.map((revision) => (
            <SubmissionCard
              key={`${projectId}-${revision.id}`}
              revision={revision}
            />
          ))}
        </div>
      )}
    </>
  );
}
