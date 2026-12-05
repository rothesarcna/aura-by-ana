import { Link, useNavigate } from "react-router-dom";

import {
  Card,
  Empty,
  ProgressBar,
  StatusBadge,
  formatDate,
} from "../ui";

import "./SectionOverview.css";

const sameId = (a, b) =>
  a != null &&
  b != null &&
  String(a) === String(b);

const safeCount = (value) => {
  const number = Number(value);

  return Number.isFinite(number)
    ? Math.max(0, Math.trunc(number))
    : 0;
};

const isActive = (item) =>
  item.archived !== true &&
  item.active !== false;

const REVIEW_STATUSES = [
  "Submitted",
  "Under Review",
  "Resubmitted",
];

function SectionIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h8" />
      <path d="M8 17h8" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

function Metric({ label, value, tone }) {
  return (
    <div
      className={`so-metric ${tone || ""}`}
    >
      <span className="so-metric-label">
        {label}
      </span>

      <strong className="so-metric-value">
        {value}
      </strong>
    </div>
  );
}

function getSectionReadiness(
  component,
  permissions
) {
  const remaining = safeCount(
    component.openTaskCount
  );

  const conflict =
    component.approvalConflict ||
    (
      component.status === "Approved" &&
      remaining > 0
    );

  if (conflict) {
    return {
      tone: "danger",
      title: "Approval conflict",
      description:
        `${remaining} unfinished revision ` +
        `${remaining === 1 ? "task remains" : "tasks remain"}.`,
    };
  }

  if (component.status === "Approved") {
    return {
      tone: "success",
      title: "Approved section",
      description:
        "Academic review is complete.",
    };
  }

  if (
    REVIEW_STATUSES.includes(
      component.status
    )
  ) {
    return {
      tone: "review",
      title: permissions.canReviewComponent(
        component
      )
        ? "Ready for your review"
        : "Awaiting review",
      description:
        "Submitted work is available in Details.",
    };
  }

  if (
    component.status === "For Revision" &&
    remaining > 0
  ) {
    return {
      tone: "warning",
      title: "Revision required",
      description:
        `${remaining} remaining ` +
        `${remaining === 1 ? "task" : "tasks"} before resubmission.`,
    };
  }

  if (
    component.status === "For Revision"
  ) {
    return {
      tone: "success",
      title: "Revision tasks cleared",
      description:
        "Review the revised work before resubmission.",
    };
  }

  return {
    tone: "neutral",
    title: "Work in progress",
    description:
      "Prepare the section for submission.",
  };
}

function SectionCard({
  component,
  feedback,
  permissions,
  ownerName,
  busyId,
  formOpen,
  onEdit,
  onArchive,
}) {
  const navigate = useNavigate();

  const progress = Math.min(
    100,
    safeCount(component.progress)
  );

  const total = safeCount(
    component.totalTaskCount
  );

  const completed = safeCount(
    component.completedTaskCount
  );

  const remaining = safeCount(
    component.openTaskCount
  );

  const relatedFeedback = feedback.filter(
    (item) =>
      isActive(item) &&
      sameId(
        item.componentId,
        component.id
      ) &&
      item.status !== "Superseded"
  );

  const openFeedback = relatedFeedback.filter(
    (item) =>
      String(item.type || "")
        .toLowerCase() === "feedback" &&
      item.status === "Open"
  ).length;

  const openClarifications =
    relatedFeedback.filter(
      (item) =>
        String(item.type || "")
          .toLowerCase() === "clarification" &&
        item.status === "Open"
    ).length;

  const readiness = getSectionReadiness(
    component,
    permissions
  );

  const detailsPath =
    "/dashboard/components/details?id=" +
    encodeURIComponent(component.id);

  const isBusy = sameId(
    busyId,
    component.id
  );

  return (
    <article
      className="so-section-card"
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

        navigate(detailsPath);
      }}
    >
      <div className="so-card-top">
        <div className="so-section-icon">
          <SectionIcon />
        </div>

        <StatusBadge
          status={component.status}
        />
      </div>

      <div className="so-card-heading">
        <span className="so-section-type">
          {component.type || "Other"}
        </span>

        <h3>{component.name}</h3>

        {component.description && (
          <p className="so-description">
            {component.description}
          </p>
        )}
      </div>

      <div className="so-progress">
        <div className="so-progress-heading">
          <span>Revision progress</span>

          <strong>{progress}%</strong>
        </div>

        <ProgressBar value={progress} />

        <small className="muted">
          {total > 0
            ? `${completed} of ${total} tasks completed`
            : component.status === "Approved"
              ? "Approved section"
              : "No tasks yet"}
        </small>

        {remaining > 0 && (
          <small className="muted">
            {remaining} remaining
          </small>
        )}
      </div>

      <div className="so-record-counts">
        <div>
          <strong>{openFeedback}</strong>
          <span>Open feedback</span>
        </div>

        <div>
          <strong>
            {openClarifications}
          </strong>
          <span>Clarifications</span>
        </div>

        <div>
          <strong>{remaining}</strong>
          <span>Open tasks</span>
        </div>
      </div>

      <dl className="so-section-meta">
        <div>
          <dt>Owner</dt>
          <dd>{ownerName(component)}</dd>
        </div>

        <div>
          <dt>Due date</dt>

          <dd>
            {formatDate(component.due)}

            {component.overdue && (
              <span className="so-overdue">
                Overdue
              </span>
            )}
          </dd>
        </div>
      </dl>

      <div
        className={
          `so-readiness so-${readiness.tone}`
        }
      >
        <strong>
          {readiness.title}
        </strong>

        <small>
          {readiness.description}
        </small>
      </div>

      <div className="so-card-actions">
        <Link
          className="btn so-details-button"
          to={detailsPath}
        >
          <span>Details</span>
          <ArrowIcon />
        </Link>

        {(
          permissions.canEditComponent ||
          permissions.canArchiveComponent
        ) && (
          <div className="so-secondary-actions">
            {permissions.canEditComponent && (
              <button
                type="button"
                className="btn ghost small"
                disabled={
                  busyId !== null ||
                  formOpen
                }
                onClick={() =>
                  onEdit(component)
                }
              >
                Edit
              </button>
            )}

            {permissions.canArchiveComponent && (
              <button
                type="button"
                className="btn ghost small danger"
                disabled={
                  busyId !== null ||
                  formOpen
                }
                onClick={() =>
                  onArchive(component)
                }
              >
                {isBusy
                  ? "Archiving..."
                  : "Archive"}
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

export default function SectionOverview({
  components = [],
  shownComponents = [],
  feedback = [],
  permissions,
  ownerName,
  busyId,
  formOpen,
  onEdit,
  onArchive,
}) {
  const activeComponents =
    components.filter(isActive);

  const visibleComponents =
    shownComponents.filter(isActive);

  const approved =
    activeComponents.filter(
      (component) =>
        component.status === "Approved"
    ).length;

  const awaitingReview =
    activeComponents.filter(
      (component) =>
        REVIEW_STATUSES.includes(
          component.status
        )
    ).length;

  const forRevision =
    activeComponents.filter(
      (component) =>
        component.status === "For Revision"
    ).length;

  const conflicts =
    activeComponents.filter(
      (component) =>
        component.approvalConflict ||
        (
          component.status === "Approved" &&
          safeCount(component.openTaskCount) > 0
        )
    ).length;

  return (
    <section className="so-overview">
      <div className="so-intro">
        <div>
          <h2>Section overview</h2>

          <p className="muted">
            {permissions.isAdviser
              ? "Monitor academic sections, review progress and submitted work."
              : "Track your academic sections, revision tasks and submission readiness."}
          </p>
        </div>
      </div>

      <div className="so-metrics">
        <Metric
          label="Total sections"
          value={activeComponents.length}
        />

        <Metric
          label="Approved"
          value={approved}
          tone="so-metric-success"
        />

        <Metric
          label="Awaiting review"
          value={awaitingReview}
        />

        <Metric
          label="For revision"
          value={forRevision}
          tone="so-metric-warning"
        />
      </div>

      {conflicts > 0 && (
        <div
          className="so-conflict-banner"
          role="status"
        >
          <strong>
            Approval conflicts detected
          </strong>

          <span>
            {conflicts} approved{" "}
            {conflicts === 1
              ? "section has"
              : "sections have"}{" "}
            unfinished revision tasks.
            Review the affected sections
            before treating them as complete.
          </span>
        </div>
      )}

      <div className="so-results-heading">
        <strong>Academic sections</strong>

        <span className="muted">
          Showing {visibleComponents.length}
          {" of "}
          {activeComponents.length}
        </span>
      </div>

      {activeComponents.length === 0 ? (
        <Card>
          <Empty
            text={
              permissions.canCreateComponent
                ? "No components yet. Add your first chapter, diagram, prototype or presentation."
                : "No academic sections have been added to this project yet."
            }
          />
        </Card>
      ) : visibleComponents.length === 0 ? (
        <Card>
          <Empty
            text="No components match your filters."
          />
        </Card>
      ) : (
        <div className="so-section-grid">
          {visibleComponents.map(
            (component) => (
              <SectionCard
                key={component.id}
                component={component}
                feedback={feedback}
                permissions={permissions}
                ownerName={ownerName}
                busyId={busyId}
                formOpen={formOpen}
                onEdit={onEdit}
                onArchive={onArchive}
              />
            )
          )}
        </div>
      )}
    </section>
  );
}