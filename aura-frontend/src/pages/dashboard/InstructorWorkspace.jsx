import { getReviewRecordIssue } from "../../utils/submissionLifecycle";
import { Link } from "react-router-dom";

import {
  Empty,
  ProgressBar,
  StatusBadge,
  formatDate,
} from "../../components/ui";

import {
  getProjectPermissions,
} from "../../utils/projectPermissions";

import {
  sectionRoute,
  sectionDetailsRoute,
  sameSectionId,
} from "../../utils/sectionNavigation";

import "./StudentWorkspace.css";
import "./InstructorWorkspace.css";

const ROUTES = {
  awaitingReview: "/dashboard/revisions/awaiting-review",
  sections: "/dashboard/components/list",
  revisions: "/dashboard/revisions/for-revision",
  approved: "/dashboard/revisions/approved",
  clarifications: "/dashboard/feedback/clarifications",
};

const REVIEW_STATUSES = [
  "Submitted",
  "Under Review",
  "Resubmitted",
];

const isActive = (item) =>
  item.archived !== true &&
  item.active !== false;

function Metric({
  label,
  value,
  description,
  to,
  tone = "",
}) {
  return (
    <Link
      to={to}
      className={`sw-metric ${tone}`}
    >
      <span className="sw-metric-label">
        {label}
      </span>

      <strong className="sw-metric-value">
        {value}
      </strong>

      <span className="sw-metric-description">
        {description}
      </span>

      <span
        className="sw-metric-arrow"
        aria-hidden="true"
      >
        {"\u2192"}
      </span>
    </Link>
  );
}

function CardHeading({
  title,
  description,
  to,
  linkLabel,
}) {
  return (
    <div className="sw-card-heading">
      <div>
        <h3>{title}</h3>

        {description && (
          <p className="muted">
            {description}
          </p>
        )}
      </div>

      {to && (
        <Link to={to}>
          {linkLabel || "View all"} {"\u2192"}
        </Link>
      )}
    </div>
  );
}

export default function InstructorWorkspace({
  project,
  user,
  data = {},
}) {
  const permissions = getProjectPermissions(
    user,
    project,
    data.members || []
  );

  const components = (
    data.components || []
  ).filter(isActive);

  const feedback = (
    data.feedback || []
  ).filter(isActive);

  const reviewQueue = components.filter(
    (component) =>
      REVIEW_STATUSES.includes(component.status)
  );

  const reviewIssue = (component) => getReviewRecordIssue(component, data.submissions || []);
  const validReviews = reviewQueue.filter(component => !reviewIssue(component));
  const reviewIssues = reviewQueue.length - validReviews.length;
  const actionableReviews = validReviews.filter(permissions.canReviewComponent);

  const revisionSections = components.filter(
    (component) =>
      component.status === "For Revision"
  );

  const approvedSections = components.filter(
    (component) =>
      component.status === "Approved"
  );

  const pendingSections = components.filter(
    (component) =>
      component.status === "Pending"
  );

  const openClarifications = feedback.filter(
    (item) =>
      String(item.type || "").toLowerCase() ===
        "clarification" &&
      item.status === "Open"
  );

  const unansweredClarifications =
    openClarifications.filter(
      (item) =>
        (item.replies || []).length === 0
    );

  const clarificationQueue = [
    ...unansweredClarifications,
    ...openClarifications.filter(
      (item) =>
        (item.replies || []).length > 0
    ),
  ];

  const approvalPercentage =
    components.length > 0
      ? Math.round(
          (approvedSections.length /
            components.length) *
            100
        )
      : 0;

  const sectionName = (componentId) =>
    components.find((component) =>
      sameSectionId(component.id, componentId)
    )?.name || "General project";

  const primaryAction =
    actionableReviews.length > 0
      ? {
          label: "Review Submissions",
          to: ROUTES.awaitingReview,
        }
      : openClarifications.length > 0
        ? {
            label: "Review Clarifications",
            to: ROUTES.clarifications,
          }
        : {
            label: "Project Sections",
            to: ROUTES.sections,
          };

  const progressGroups = [
    {
      label: "Approved",
      count: approvedSections.length,
      tone: "approved",
      to: ROUTES.approved,
    },
    {
      label: "Awaiting review",
      count: validReviews.length,
      tone: "review",
      to: ROUTES.awaitingReview,
    },
    ...(reviewIssues > 0 ? [{
      label: "Submission record issues",
      count: reviewIssues,
      tone: "revision",
      to: ROUTES.awaitingReview,
    }] : []),
    {
      label: "Awaiting student revisions",
      count: revisionSections.length,
      tone: "revision",
      to: ROUTES.revisions,
    },
    {
      label: "Pending submission",
      count: pendingSections.length,
      tone: "pending",
      to: ROUTES.sections,
    },
  ];

  return (
    <div className="dashboard-page student-workspace instructor-workspace">

      {/* PROJECT HEADER */}

      <section className="hero sw-hero">
        <div className="hero-text">
          <div className="eyebrow">
            Instructor Workspace
          </div>

          <h1>{project.title}</h1>

          <p>
            {[
              project.subjectSection,
              project.semester,
            ]
              .filter(Boolean)
              .join(" \u2022 ")}
          </p>

          <p>
            Review student work, provide academic
            guidance and monitor project approvals.
          </p>
        </div>

        <div className="sw-hero-actions">
          <Link
            className="sw-primary-action"
            to={primaryAction.to}
          >
            {primaryAction.label} {"\u2192"}
          </Link>
        </div>
      </section>

      {/* SUPERVISION METRICS */}

      <section
        className="sw-metrics"
        aria-label="Supervision summary"
      >
        <Metric
          label="Awaiting Review"
          value={validReviews.length}
          description={`${actionableReviews.length} available for review${reviewIssues ? `; ${reviewIssues} record issue(s)` : ""}`}
          to={ROUTES.awaitingReview}
        />

        <Metric
          label="Open Clarifications"
          value={openClarifications.length}
          description={`${unansweredClarifications.length} without replies`}
          to={ROUTES.clarifications}
        />

        <Metric
          label="Sections for Revision"
          value={revisionSections.length}
          description="Awaiting student revisions"
          to={ROUTES.revisions}
        />

        <Metric
          label="Approved Sections"
          value={`${approvedSections.length} / ${components.length}`}
          description={`${approvalPercentage}% approved`}
          to={ROUTES.approved}
          tone="positive"
        />
      </section>

      {/* INSTRUCTOR REVIEW QUEUE */}

      <section className="card sw-card iw-review-card">
        <CardHeading
          title="Review Queue"
          description="Student submissions requiring academic review."
          to={ROUTES.awaitingReview}
          linkLabel="View review queue"
        />

        {reviewQueue.length === 0 ? (
          <Empty text="No submissions are awaiting review." />
        ) : (
          <div
            className="aura-card-scroll"
            tabIndex={0}
            role="region"
            aria-label="Submissions awaiting review"
          >
            {reviewQueue.map((component) => {
              const issue = reviewIssue(component);
              const canReview = !issue && permissions.canReviewComponent(component);

              return (
                <div
                  className="iw-review-row"
                  key={component.id}
                >
                  <div className="sw-row-content">
                    <strong>
                      {component.name}
                    </strong>

                    <StatusBadge
                      status={component.status}
                    />

                    {issue && <small className="alert error" role="status">{issue}</small>}
                    {component.due && (
                      <small className="muted">
                        Section deadline:{" "}
                        {formatDate(component.due)}
                      </small>
                    )}
                  </div>

                  <Link
                    className="iw-review-action"
                    to={`${sectionDetailsRoute(component.id)}&panel=section-submissions`}
                  >
                    {issue ? "View section" : canReview
                      ? "Review work"
                      : "View submission"}
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ACADEMIC GUIDANCE AND PROGRESS */}

      <div className="iw-dashboard-grid">

        {/* CLARIFICATION QUEUE */}

        <section className="card sw-card">
          <CardHeading
            title="Clarifications"
            description="Student questions requiring academic guidance."
            to={ROUTES.clarifications}
            linkLabel="View clarifications"
          />

          <div className="iw-clarification-summary">
            <span>
              <strong>
                {unansweredClarifications.length}
              </strong>{" "}
              without replies
            </span>

            <span>
              <strong>
                {openClarifications.length -
                  unansweredClarifications.length}
              </strong>{" "}
              replied, still open
            </span>
          </div>

          {clarificationQueue.length === 0 ? (
            <Empty text="No open clarification requests." />
          ) : (
            <div
              className="aura-card-scroll"
              tabIndex={0}
              role="region"
              aria-label="Open clarification requests"
            >
              {clarificationQueue.map((item) => {
                const hasReplies =
                  (item.replies || []).length > 0;

                return (
                  <div
                    className="iw-clarification-row"
                    key={item.id}
                  >
                    <div className="sw-row-content">
                      <strong>
                        {sectionName(item.componentId)}
                      </strong>

                      <p className="iw-clamp">
                        {item.text ||
                          "Clarification request"}
                      </p>

                      <small className="muted">
                        {item.givenBy ||
                          "Project member"}
                      </small>

                      <span
                        className={`iw-response-state ${
                          hasReplies
                            ? "responded"
                            : "unanswered"
                        }`}
                      >
                        {hasReplies
                          ? "Replies recorded"
                          : "No reply yet"}
                      </span>
                    </div>

                    <Link
                      className="iw-review-action"
                      to={sectionRoute(
                        `/dashboard/feedback/details?id=${item.id}`,
                        item.componentId
                      )}
                    >
                      {hasReplies
                        ? "View discussion"
                        : "View question"}
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* ACADEMIC APPROVAL PROGRESS */}

        <section className="card sw-card">
          <CardHeading
            title="Academic Progress"
            description="Completion based on approved project sections."
            to={ROUTES.sections}
            linkLabel="View sections"
          />

          <div className="iw-approval-overview">
            <div className="iw-approval-heading">
              <div>
                <span className="muted">
                  Overall approval
                </span>

                <strong>
                  {approvalPercentage}%
                </strong>
              </div>

              <span className="muted">
                {approvedSections.length} of{" "}
                {components.length} approved
              </span>
            </div>

            <ProgressBar
              value={approvalPercentage}
              label="Academic approval progress"
            />
          </div>

          <div className="iw-progress-breakdown">
            {progressGroups.map((group) => (
              <Link
                key={group.label}
                to={group.to}
                className="iw-progress-row"
              >
                <span
                  className={`iw-status-dot ${group.tone}`}
                  aria-hidden="true"
                />

                <span className="iw-progress-label">
                  {group.label}
                </span>

                <strong>
                  {group.count}
                </strong>

                <span
                  className="muted"
                  aria-hidden="true"
                >
                  {"\u2192"}
                </span>
              </Link>
            ))}
          </div>

          <p className="iw-progress-note muted">
            A section contributes to overall academic
            completion only after it is approved.
          </p>
        </section>
      </div>
    </div>
  );
}
