import { Link } from "react-router-dom";

import {
  CommitRow,
  Empty,
  ProgressBar,
  StatusBadge,
  formatDate,
} from "../../components/ui";

import {
  getProjectPermissions,
} from "../../utils/projectPermissions";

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

  const submittedSections =
    reviewQueue.filter(
      (component) =>
        component.status === "Submitted"
    );

  const resubmittedSections =
    reviewQueue.filter(
      (component) =>
        component.status === "Resubmitted"
    );

  const underReviewSections =
    reviewQueue.filter(
      (component) =>
        component.status === "Under Review"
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
            to={primaryReviewRoute}
          >
            Review Submissions →
          </Link>

          <Link
            className="sw-secondary-action"
            to={ROUTES.sections}
          >
            Project Sections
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

      <div className="sw-grid">
        <section className="card sw-card">
          <div className="sw-card-heading">
            <div>
              <h3>Submission Review Queue</h3>

              <p className="muted">
                Academic work awaiting review.
              </p>
            </div>

            <span className="sw-heading-count">
              {reviewQueue.length}
            </span>
          </div>

          <div className="iw-review-summary">
            <Link to={ROUTES.submitted}>
              <strong>
                {submittedSections.length}
              </strong>
              <small>Submitted</small>
            </Link>

            <Link to={ROUTES.underReview}>
              <strong>
                {underReviewSections.length}
              </strong>
              <small>Under Review</small>
            </Link>

            <Link to={ROUTES.resubmitted}>
              <strong>
                {resubmittedSections.length}
              </strong>
              <small>Resubmitted</small>
            </Link>
          </div>

          {reviewQueue.length === 0 ? (
            <Empty text="No submissions are currently awaiting review." />
          ) : (
            reviewQueue
              .slice(0, 6)
              .map((component) => {
                const canReview =
                  permissions.canReviewComponent(
                    component
                  );

                return (
                  <div
                    className="iw-review-row"
                    key={component.id}
                  >
                    <div className="sw-row-content">
                      <strong>
                        {component.name}
                      </strong>

                      <small className="muted">
                        {component.due
                          ? `Deadline: ${formatDate(component.due)}`
                          : "No deadline"}
                      </small>

                      <StatusBadge
                        status={component.status}
                      />

                      {Number(
                        component.openTaskCount || 0
                      ) > 0 && (
                        <small className="warn">
                          {
                            component.openTaskCount
                          }{" "}
                          unfinished revision task(s)
                        </small>
                      )}
                    </div>

                    <Link
                      className="iw-review-action"
                      to={reviewRoute(
                        component.status
                      )}
                    >
                      {canReview
                        ? "Review"
                        : "View"}
                      {" →"}
                    </Link>
                  </div>
                );
              })
          )}
        </section>

        <section className="card sw-card">
          <div className="sw-card-heading">
            <div>
              <h3>Pending Clarifications</h3>

              <p className="muted">
                Questions requiring follow-up.
              </p>
            </div>

            <Link to={ROUTES.clarifications}>
              View all →
            </Link>
          </div>

          {pendingClarifications.length === 0 ? (
            <Empty text="No open clarification requests." />
          ) : (
            pendingClarifications
              .slice(0, 5)
              .map((item) => (
                <Link
                  className="sw-task-row"
                  key={item.id}
                  to={ROUTES.clarifications}
                >
                  <div className="sw-row-content">
                    <strong className="iw-clamp">
                      {item.text ||
                        "Clarification request"}
                    </strong>

                    <small className="muted">
                      {sectionName(
                        item.componentId
                      )}
                    </small>

                    {item.author && (
                      <small className="muted">
                        From: {item.author}
                      </small>
                    )}
                  </div>

                  <span className="sw-arrow">
                    →
                  </span>
                </Link>
              ))
          )}

          <div className="sw-card-footer">
            <Link to={ROUTES.feedback}>
              {openFeedback.length} unresolved
              feedback item(s) →
            </Link>
          </div>
        </section>
      </div>

      <div className="sw-grid">
        <section className="card sw-card">
          <div className="sw-card-heading">
            <div>
              <h3>Revision Monitoring</h3>

              <p className="muted">
                Track outstanding student work.
              </p>
            </div>

            <Link to={ROUTES.tasks}>
              View tasks →
            </Link>
          </div>

          <div className="sw-overall-progress">
            <div className="sw-progress-label">
              <span>Task completion</span>

              <strong>
                {completedTasks.length} /{" "}
                {tasks.length}
              </strong>
            </div>

            <ProgressBar
              value={taskPercentage}
            />

            <small className="muted">
              {pendingTasks.length} unfinished
              task(s)
            </small>
          </div>

          {pendingTasks.length === 0 ? (
            <Empty text="No outstanding revision tasks." />
          ) : (
            pendingTasks
              .slice(0, 5)
              .map((task) => (
                <Link
                  className="sw-task-row"
                  key={task.id}
                  to={ROUTES.tasks}
                >
                  <div className="sw-row-content">
                    <strong>
                      {task.title}
                    </strong>

                    <small className="muted">
                      {sectionName(
                        task.componentId
                      )}
                    </small>

                    <small className="muted">
                      Assigned to:{" "}
                      {memberName(task.assignee)}
                    </small>

                    {task.due && (
                      <small className="muted">
                        Due: {formatDate(task.due)}
                      </small>
                    )}
                  </div>

                  <StatusBadge
                    status={task.status}
                  />
                </Link>
              ))
          )}
        </section>

        <section className="card sw-card">
          <div className="sw-card-heading">
            <div>
              <h3>Academic Progress</h3>

              <p className="muted">
                Monitor section completion.
              </p>
            </div>

            <Link to={ROUTES.sections}>
              View sections →
            </Link>
          </div>

          <div className="sw-overall-progress">
            <div className="sw-progress-label">
              <span>Overall project progress</span>

              <strong>{overall}%</strong>
            </div>

            <ProgressBar value={overall} />

            <small className="muted">
              Average section progress
            </small>
          </div>

          <div className="sw-approval-summary">
            <div className="sw-progress-label">
              <span>Section approvals</span>

              <strong>
                {approvedSections.length} /{" "}
                {components.length}
              </strong>
            </div>

            <ProgressBar
              value={approvalPercentage}
            />
          </div>

          {components.length === 0 ? (
            <Empty text="No project sections have been created." />
          ) : (
            components
              .slice(0, 5)
              .map((component) => (
                <div
                  className="sw-section-row"
                  key={component.id}
                >
                  <div className="sw-section-title">
                    <strong>
                      {component.name}
                    </strong>

                    <StatusBadge
                      status={component.status}
                    />
                  </div>

                  <div className="sw-section-progress">
                    <ProgressBar
                      value={component.progress}
                    />

                    <small>
                      {component.progress}%
                    </small>
                  </div>
                </div>
              ))
          )}
        </section>
      </div>

      <section className="card sw-card">
        <div className="sw-card-heading">
          <div>
            <h3>Recent Project Activity</h3>

            <p className="muted">
              Monitor submissions, revisions
              and project updates.
            </p>
          </div>

          <Link to={ROUTES.history}>
            View full timeline →
          </Link>
        </div>

        {history.length === 0 ? (
          <Empty text="No recent project activities." />
        ) : (
          history
            .slice(0, 5)
            .map((entry) => (
              <CommitRow
                key={entry.id}
                entry={entry}
              />
            ))
        )}
      </section>
    </div>
  );
}