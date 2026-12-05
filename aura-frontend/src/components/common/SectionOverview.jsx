import { getReviewRecordIssue } from "../../utils/submissionLifecycle";
import { getSectionWorkflow } from "../../utils/sectionWorkflow";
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

function SectionCard({
  component,
  feedback,
  data,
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

  const readiness = getSectionWorkflow(
    component,
    permissions,
    feedback,
    permissions.isAdviser ? data : null
  );

  const detailsPath =
    "/dashboard/components/details?id=" +
    encodeURIComponent(component.id) +
    "&panel=" +
    encodeURIComponent(readiness.panel);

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
        {component.type &&
          component.type !== "Other" && (
            <span className="so-section-type">
              {component.type}
            </span>
          )}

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

        {total > 0 ? (
          <small className="muted">
            {completed} of {total} tasks completed
          </small>
        ) : component.status !== "Approved" ? (
          <small className="muted">
            No tasks yet
          </small>
        ) : null}
      </div>

      {(openFeedback > 0 ||
        openClarifications > 0 ||
        remaining > 0) && (
        <div className="so-outstanding">
          {openFeedback > 0 && (
            <span>
              {openFeedback} open feedback
            </span>
          )}

          {openClarifications > 0 && (
            <span>
              {openClarifications} open{" "}
              {openClarifications === 1
                ? "clarification"
                : "clarifications"}
            </span>
          )}

          {remaining > 0 && (
            <span>
              {remaining} open{" "}
              {remaining === 1 ? "task" : "tasks"}
            </span>
          )}
        </div>
      )}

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

      {(component.status !== "Approved" ||
        readiness.tone === "danger") && (
        <div
          className={`so-readiness so-${readiness.tone}`}
        >
          <strong>{readiness.title}</strong>

          {readiness.tone !== "neutral" && (
            <small>{readiness.description}</small>
          )}
        </div>
      )}

      <div className="so-card-actions">
        <Link
          className="btn so-details-button"
          to={detailsPath}
        >
          <span>{readiness.action}</span>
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
  data = null,
  permissions,
  ownerName,
  busyId,
  formOpen,
  onEdit,
  onArchive,
}) {
  const activeComponents =
    components.filter(isActive);

  const attentionRank = (component) =>
    getSectionWorkflow(
      component,
      permissions,
      feedback,
      permissions.isAdviser ? data : null
    ).rank;

  const visibleComponents = shownComponents
    .filter(isActive)
    .sort((a, b) =>
      attentionRank(a) - attentionRank(b) ||
      String(a.due || "9999-12-31").localeCompare(
        String(b.due || "9999-12-31")
      )
    );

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
        ) && (!permissions.isAdviser || !data ||
          !getReviewRecordIssue(component, data.submissions || []))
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
                ? "No sections yet. Add your first chapter, diagram, prototype or presentation."
                : "No academic sections have been added to this project yet."
            }
          />
        </Card>
      ) : visibleComponents.length === 0 ? (
        <Card>
          <Empty
            text="No sections match your filters."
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
                data={data}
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
