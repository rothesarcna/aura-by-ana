import { Link } from "react-router-dom";
import {
  CommitRow,
  Empty,
  ProgressBar,
  StatusBadge,
  daysUntil,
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

const ROUTES = {
  sections: "/dashboard/components/list",
  tasks: "/dashboard/team/tasks",
  feedback: "/dashboard/feedback/all",
  clarifications: "/dashboard/feedback/clarifications",
  pending: "/dashboard/revisions/pending",
  revision: "/dashboard/revisions/for-revision",
  submitted: "/dashboard/revisions/submitted",
  review: "/dashboard/revisions/under-review",
  resubmitted: "/dashboard/revisions/resubmitted",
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

const isOverdue = (date) =>
  Boolean(date && daysUntil(date) < 0);

const byDeadline = (a, b) =>
  (a.due || "9999-12-31").localeCompare(
    b.due || "9999-12-31"
  );

function DeadlineLabel({ date }) {
  if (!date) {
    return (
      <span className="muted">
        No deadline
      </span>
    );
  }

  const days = daysUntil(date);

  return (
    <span
      className={
        days < 0
          ? "danger"
          : days <= 7
            ? "warn"
            : "muted"
      }
    >
      {days < 0
        ? `${Math.abs(days)} day(s) overdue`
        : days === 0
          ? "Due today"
          : `${days} day(s) left`}
    </span>
  );
}

function MetricCard({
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

function AttentionRow({
  title,
  description,
  count,
  to,
  tone,
}) {
  return (
    <Link
      to={to}
      className="sw-attention-row"
    >
      <span className={`sw-count ${tone}`}>
        {count}
      </span>

      <span className="sw-row-content">
        <strong>{title}</strong>

        <small className="muted">
          {description}
        </small>
      </span>

      <span
        className="sw-arrow"
        aria-hidden="true"
      >
        →
      </span>
    </Link>
  );
}

export default function StudentWorkspace({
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

  const memberId =
    permissions.currentMember?.id;

  const unfinishedTasks = tasks.filter(
    (task) => task.status !== "Done"
  );

  const myTasks = unfinishedTasks
    .filter((task) =>
      sameId(task.assignee, memberId)
    )
    .sort(byDeadline);

  const overdueTasks = myTasks.filter(
    (task) => isOverdue(task.due)
  );

  const unassignedTasks =
    unfinishedTasks.filter(
      (task) => !task.assignee
    );

  const approvedSections =
    components.filter(
      (component) =>
        component.status === "Approved"
    );

  const awaitingReview =
    components.filter((component) =>
      [
        "Submitted",
        "Under Review",
        "Resubmitted",
      ].includes(component.status)
    );

  const readyToSubmit =
    components.filter((component) =>
      permissions.canSubmitComponent(
        component
      )
    );

  const overdueSections = components
    .filter(
      (component) =>
        component.status !== "Approved" &&
        isOverdue(component.due)
    )
    .sort(byDeadline);

  const openFeedback = feedback.filter(
    (item) =>
      item.type === "feedback" &&
      item.status === "Open"
  );

  const openClarifications =
    feedback.filter(
      (item) =>
        item.type === "clarification" &&
        item.status === "Open"
    );

  const unlinkedFeedback =
    openFeedback.filter(
      (item) =>
        !tasks.some((task) =>
          sameId(
            task.feedbackId,
            item.id
          )
        )
    );

  const upcomingSections = components
    .filter(
      (component) =>
        component.status !== "Approved" &&
        component.due &&
        !isOverdue(component.due)
    )
    .sort(byDeadline);

  const approvalPercentage =
    components.length > 0
      ? Math.round(
          (approvedSections.length /
            components.length) *
            100
        )
      : 0;

  const reviewRoute =
    awaitingReview.some(
      (component) =>
        component.status === "Submitted"
    )
      ? ROUTES.submitted
      : awaitingReview.some(
            (component) =>
              component.status ===
              "Resubmitted"
          )
        ? ROUTES.resubmitted
        : ROUTES.review;

  const submissionRoute =
    readyToSubmit.some(
      (component) =>
        component.status === "For Revision"
    )
      ? ROUTES.revision
      : ROUTES.pending;

  const attentionItems = [

    {
      title: "Feedback needs action",
      description:
        "Review feedback without linked revision tasks.",
      count: unlinkedFeedback.length,
      to: ROUTES.feedback,
      tone: "warning",
    },
    {
      title: "Open clarifications",
      description:
        "Follow up on unresolved questions.",
      count: openClarifications.length,
      to: ROUTES.clarifications,
      tone: "warning",
    },
    {
      title: "Eligible for submission",
      description:
        "Review your work before submitting or resubmitting.",
      count: readyToSubmit.length,
      to: submissionRoute,
      tone: "positive",
    },
    ...(permissions.canManageMembers
      ? [
          {
            title: "Unassigned tasks",
            description:
              "Assign outstanding tasks to your team.",
            count: unassignedTasks.length,
            to: ROUTES.tasks,
            tone: "warning",
          },
        ]
      : []),
  ].filter((item) => item.count > 0);

  const sectionName = (componentId) =>
    components.find((component) =>
      sameId(component.id, componentId)
    )?.name || "General project task";

  return (
    <div className="dashboard-page student-workspace">
      <section className="hero sw-hero">
        <div className="hero-text">
          <div className="eyebrow">
            Student Workspace
          </div>

          <h1>{project.title}</h1>

          <p>
            {[
              project.subjectSection,
              project.professor,
            ]
              .filter(Boolean)
              .join(" • ")}
          </p>

          <p>
            {project.description ||
              "Stay on track with your academic work, feedback and revisions."}
          </p>
        </div>

        <div className="sw-hero-actions">
          <Link
            className="sw-primary-action"
            to={ROUTES.sections}
          >
            Project Sections →
          </Link>

          <Link
            className="sw-secondary-action"
            to={ROUTES.tasks}
          >
            My Next Actions
          </Link>
        </div>
      </section>

      <section
        className="sw-metrics"
        aria-label="Project summary"
      >
        <MetricCard
          label="My Pending Tasks"
          value={myTasks.length}
          description={
            overdueTasks.length
              ? `${overdueTasks.length} overdue`
              : "Assigned to you"
          }
          to={ROUTES.tasks}
          tone={
            overdueTasks.length
              ? "urgent"
              : ""
          }
        />

        <MetricCard
          label="Unresolved Feedback"
          value={openFeedback.length}
          description="Across the project"
          to={ROUTES.feedback}
        />

        <MetricCard
          label="Awaiting Review"
          value={awaitingReview.length}
          description="Submitted sections"
          to={reviewRoute}
        />

        <MetricCard
          label="Approved Sections"
          value={`${approvedSections.length} / ${components.length}`}
          description={`${approvalPercentage}% approved`}
          to={ROUTES.sections}
          tone="positive"
        />
      </section>

      <div className="sw-grid">
        <section className="card sw-card">
          <div className="sw-card-heading">
            <div>
              <h3>Needs Your Attention</h3>
              <p className="muted">
                Your tasks and important project follow-ups.
              </p>
            </div>

            <Link to={ROUTES.tasks}>
              All tasks →
            </Link>
          </div>

          {components.length === 0 && (
            <>
              <Empty text="Create project sections to organize your academic work." />

              {permissions.canCreateComponent && (
                <Link
                  className="btn ghost full-btn"
                  to={ROUTES.sections}
                >
                  Set Up Project Sections
                </Link>
              )}
            </>
          )}

          {myTasks.length > 0 && (
            <div>
              <h4>My Next Actions</h4>

              {myTasks.slice(0, 3).map((task) => (
                <Link
                  key={task.id}
                  to={sectionRoute(
                    ROUTES.tasks,
                    components.find((component) =>
                      sameId(component.id, task.componentId)
                    )?.id
                  )}
                  className="sw-task-row"
                >
                  <div className="sw-row-content">
                    <strong>{task.title}</strong>

                    <small className="muted">
                      {sectionName(task.componentId)}
                    </small>

                    <DeadlineLabel date={task.due} />
                  </div>

                  <StatusBadge status={task.status} />
                </Link>
              ))}

              {myTasks.length > 3 && (
                <div className="sw-card-footer">
                  <Link to={ROUTES.tasks}>
                    View remaining tasks →
                  </Link>
                </div>
              )}
            </div>
          )}

          {attentionItems.length > 0 && (
            <div style={{ marginTop: myTasks.length ? 20 : 0 }}>
              <h4>Project Follow-ups</h4>

              {attentionItems.map((item) => (
                <AttentionRow
                  key={item.title}
                  {...item}
                />
              ))}
            </div>
          )}

          {components.length > 0 &&
            myTasks.length === 0 &&
            attentionItems.length === 0 && (
              <Empty text="You're all caught up." />
            )}

          <div className="sw-card-footer">
            <span className="muted">
              {unfinishedTasks.length} pending task(s)
              across the project
            </span>
          </div>
        </section>

        <section className="card sw-card">
          <div className="sw-card-heading">
            <div>
              <h3>Section Progress</h3>

              <p className="muted">
                Track your academic deliverables.
              </p>
            </div>

            <Link to={ROUTES.sections}>
              View sections →
            </Link>
          </div>

          <div className="sw-overall-progress">
            <div className="sw-progress-label">
              <span>Average section work progress</span>
              <strong>{overall}%</strong>
            </div>

            <ProgressBar value={overall} />

            <small className="muted">
              Work progress is separate from academic approval.
            </small>
          </div>

          {components.length === 0 ? (
            <Empty text="No project sections yet." />
          ) : (
            [...components]
              .sort((a, b) => {
                const approvedA =
                  a.status === "Approved" ? 1 : 0;

                const approvedB =
                  b.status === "Approved" ? 1 : 0;

                return approvedA - approvedB ||
                  byDeadline(a, b);
              })
              .slice(0, 5)
              .map((component) => (
                <Link
                  className="sw-task-row"
                  key={component.id}
                  to={sectionDetailsRoute(component.id)}
                >
                  <div className="sw-row-content">
                    <strong>{component.name}</strong>

                    <small className="muted">
                      {component.progress}% work progress
                    </small>
                  </div>

                  <StatusBadge status={component.status} />

                  <span
                    className="sw-arrow"
                    aria-hidden="true"
                  >
                    →
                  </span>
                </Link>
              ))
          )}
        </section>
      </div>

      <div className="sw-grid">
        <section className="card sw-card">
          <div className="sw-card-heading">
            <div>
              <h3>Upcoming Deadlines</h3>

              <p className="muted">
                Overdue and upcoming section deadlines.
              </p>
            </div>

            <Link to={ROUTES.sections}>
              View all →
            </Link>
          </div>

          {overdueSections.length > 0 && (
            <Link
              className="sw-overdue-notice"
              to={ROUTES.sections}
              style={{ marginTop: 0, marginBottom: 12 }}
            >
              {overdueSections.length} overdue
              section(s) require attention →
            </Link>
          )}

          {overdueSections.length === 0 &&
            upcomingSections.length === 0 ? (
              <Empty text="No outstanding section deadlines." />
            ) : (
              [
                ...overdueSections.slice(0, 3),
                ...upcomingSections.slice(0, 2),
              ].map((component) => (
                <Link
                  className="sw-deadline-row"
                  to={sectionDetailsRoute(component.id)}
                  key={component.id}
                >
                  <div className="sw-row-content">
                    <strong>{component.name}</strong>

                    <small className="muted">
                      Due: {formatDate(component.due)}
                    </small>
                  </div>

                  <DeadlineLabel date={component.due} />
                </Link>
              ))
            )}
        </section>

        <section className="card sw-card">
          <div className="sw-card-heading">
            <div>
              <h3>Recent Activity</h3>

              <p className="muted">
                Latest project updates.
              </p>
            </div>

            <Link to={ROUTES.history}>
              View full timeline →
            </Link>
          </div>

          {history.length === 0 ? (
            <Empty text="No recent activities recorded." />
          ) : (
            history.slice(0, 3).map((entry) => (
              <CommitRow
                key={entry.id}
                entry={entry}
              />
            ))
          )}
        </section>
      </div>
    </div>
  );
}