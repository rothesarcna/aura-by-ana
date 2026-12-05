import ProjectRequirementsSummary from "./ProjectRequirementsSummary";
import SectionFlowList from "./SectionFlowList";
import { Link } from "react-router-dom";

import {
  ActivityRow,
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
} from "../../utils/sectionNavigation";

import "./StudentWorkspace.css";
import "./InstructorWorkspace.css";

const ROUTES = {
  sections: "/dashboard/components/list",
  submitted: "/dashboard/revisions/submitted",
  underReview: "/dashboard/revisions/under-review",
  resubmitted: "/dashboard/revisions/resubmitted",
  revisions: "/dashboard/revisions/for-revision",
  approved: "/dashboard/revisions/approved",
  feedback: "/dashboard/feedback/all",
  clarifications: "/dashboard/feedback/clarifications",
  tasks: "/dashboard/team/tasks",
  history: "/dashboard/history/timeline",
};

const sameId = (a, b) =>
  a != null &&
  b != null &&
  a !== "" &&
  b !== "" &&
  String(a) === String(b);

const isActive = (item) =>
  item.archived !== true &&
  item.active !== false;

function reviewRoute(status) {
  switch (status) {
    case "Resubmitted":
      return ROUTES.resubmitted;

    case "Under Review":
      return ROUTES.underReview;

    default:
      return ROUTES.submitted;
  }
}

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
        →
      </span>
    </Link>
  );
}

export default function InstructorWorkspace({
  project,
  user,
  data = {},
  overall = 0,
}) {
  const permissions = getProjectPermissions(
    user,
    project,
    data.members || []
  );

  const components = (
    data.components || []
  ).filter(isActive);

  const tasks = (
    data.tasks || []
  ).filter(isActive);

  const feedback = (
    data.feedback || []
  ).filter(isActive);

  const history = data.history || [];

  const members = (
    data.members || []
  ).filter(isActive);

  const reviewQueue = components.filter(
    (component) =>
      [
        "Submitted",
        "Under Review",
        "Resubmitted",
      ].includes(component.status)
  );

  const actionableReviews =
    reviewQueue.filter(
      permissions.canReviewComponent
    );

  const revisionSections =
    components.filter(
      (component) =>
        component.status === "For Revision"
    );

  const approvedSections =
    components.filter(
      (component) =>
        component.status === "Approved"
    );

  const pendingClarifications =
    feedback.filter(
      (item) =>
        item.type === "clarification" &&
        item.status === "Open"
    );

  const openFeedback = feedback.filter(
    (item) =>
      item.type === "feedback" &&
      item.status === "Open"
  );

  const pendingTasks = tasks.filter(
    (task) => task.status !== "Done"
  );

  const completedTasks = tasks.filter(
    (task) => task.status === "Done"
  );

  const approvalPercentage =
    components.length > 0
      ? Math.round(
          (approvedSections.length /
            components.length) *
            100
        )
      : 0;

  const taskPercentage =
    tasks.length > 0
      ? Math.round(
          (completedTasks.length /
            tasks.length) *
            100
        )
      : 0;

  const primaryReviewRoute =
    actionableReviews.length > 0
      ? reviewRoute(
          actionableReviews[0].status
        )
      : reviewQueue.length > 0
        ? reviewRoute(
            reviewQueue[0].status
          )
        : ROUTES.submitted;

  const primaryAction =
    actionableReviews.length > 0
      ? {
          label: "Review Submissions",
          to: primaryReviewRoute,
        }
      : pendingClarifications.length > 0
        ? {
            label: "Review Clarifications",
            to: ROUTES.clarifications,
          }
        : reviewQueue.length > 0
          ? {
              label: "View Submissions",
              to: primaryReviewRoute,
            }
          : {
              label: "Project Sections",
              to: ROUTES.sections,
            };

  const sectionName = (componentId) =>
    components.find((component) =>
      sameId(component.id, componentId)
    )?.name || "General project";

  const memberName = (memberId) => {
    const member = members.find(
      (item) =>
        sameId(item.id, memberId)
    );

    return (
      member?.name ||
      member?.fullName ||
      "Unassigned"
    );
  };

  return (
    <div className="dashboard-page student-workspace instructor-workspace">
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
              .join(" • ")}
          </p>

          <p>
            Review submissions, provide academic
            guidance and monitor student progress.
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

      <section
        className="sw-metrics"
        aria-label="Supervision summary"
      >
        <Metric
          label="Awaiting Review"
          value={reviewQueue.length}
          description={`${actionableReviews.length} available for review`}
          to={primaryReviewRoute}
        />

        <Metric
          label="Open Clarifications"
          value={pendingClarifications.length}
          description="Student questions"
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

      <SectionFlowList components={components} permissions={permissions} data={data} />
      <ProjectRequirementsSummary data={data} />
      <section className="card sw-card">
        <div className="sw-card-heading"><h3>Recent Activity</h3><Link to={ROUTES.history}>View full timeline →</Link></div>
        <div className="aura-card-scroll" tabIndex={0} role="region" aria-label="Recent activity">
          {history.length ? history.map(entry => <ActivityRow key={entry.id} entry={entry}/>) : <Empty text="No recent activity."/>}
        </div>
      </section>
    </div>
  );
}