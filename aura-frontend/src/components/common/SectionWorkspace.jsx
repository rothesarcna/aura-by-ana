import { sectionRoute } from "../../utils/sectionNavigation";
import { Link } from "react-router-dom";

import {
  Card,
  Empty,
  ProgressBar,
  StatusBadge,
  formatDate,
} from "../ui";

import SubmissionPanel from "./SubmissionPanel";
import "./SectionWorkspace.css";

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

const active = (item) =>
  item.archived !== true &&
  item.active !== false;

const bySection = (items, componentId) =>
  (items || []).filter(
    (item) =>
      active(item) &&
      sameId(item.componentId, componentId)
  );

function getGuidance(component, permissions, openTasks) {
  const status = component.status;

  if (component.approvalConflict) {
    return {
      title: "Unfinished tasks require attention",
      text: permissions.isAdviser
        ? "Students still have unfinished tasks associated with this approved section."
        : "Complete the remaining authorized tasks associated with this approved section.",
      href: sectionRoute("/dashboard/team/tasks", component.id),
      label: "View revision tasks",
    };
  }

  if (status === "Approved") {
    return {
      title: "Section approved",
      text: "This section has completed its academic review workflow. Its records remain available for reference.",
    };
  }

  if (permissions.isAdviser) {
    if (permissions.canReviewComponent(component)) {
      return {
        title: "Submission requires review",
        text: "Examine the submitted work and record your academic review decision below.",
        href: "#section-submissions",
        label: "Review submission",
      };
    }

    return {
      title: "Monitor student progress",
      text: "Review the section's feedback, clarification requests and revision tasks while students prepare their work.",
      href: "#section-feedback",
      label: "View feedback",
    };
  }

  if (status === "For Revision" && openTasks > 0) {
    return {
      title: "Complete remaining revisions",
      text: `${openTasks} unfinished task${openTasks === 1 ? "" : "s"} must be completed before resubmission.`,
      href: "#section-tasks",
      label: "View remaining tasks",
    };
  }

  if (permissions.canSubmitComponent(component)) {
    return {
      title:
        status === "For Revision"
          ? "Ready for resubmission"
          : "Prepare your submission",
      text:
        status === "For Revision"
          ? "The remaining revision tasks are complete. Check your revised work before resubmitting."
          : "Prepare your academic work and submit its reference when it is ready for review.",
      href: "#section-submissions",
      label:
        status === "For Revision"
          ? "Resubmit work"
          : "Prepare submission",
    };
  }

  if (permissions.canReviewComponent(component)) {
    return {
      title: "Record academic review",
      text: "Record the authorized external adviser decision using the submission panel.",
      href: "#section-submissions",
      label: "View review options",
    };
  }

  return {
    title: "Awaiting academic review",
    text: "Monitor feedback and clarification requests while waiting for the review outcome.",
    href: "#section-feedback",
    label: "View feedback",
  };
}

function WorkspaceLink({ href, children }) {
  if (href.startsWith("#")) {
    return (
      <a className="btn ghost small" href={href}>
        {children}
      </a>
    );
  }

  return (
    <Link className="btn ghost small" to={href}>
      {children}
    </Link>
  );
}

function Metric({ label, value, description }) {
  return (
    <div className="sx-metric">
      <span className="sx-metric-label">
        {label}
      </span>

      <strong>{value}</strong>

      <small className="muted">
        {description}
      </small>
    </div>
  );
}

function RecordList({ items, empty, render }) {
  if (!items.length) {
    return <Empty text={empty} />;
  }

  return (
    <div className="sx-record-list">
      {items.map((item) => (
        <div
          className="sx-record"
          key={item.id}
        >
          {render(item)}
        </div>
      ))}
    </div>
  );
}

function FeedbackRecord({ item }) {
  return (
    <>
      <div className="sx-record-main">
        <Link
          className="sx-record-title"
          to={sectionRoute(`/dashboard/feedback/details?id=${item.id}`, item.componentId)}
        >
          {item.text || "Feedback record"}
        </Link>

        <small className="muted">
          {item.author || "Unknown author"}
          {" · "}
          {formatDate(item.date)}
          {" · "}
          Version {item.version || 1}
        </small>

        {item.type === "clarification" ? (
          <small className="muted">
            {(item.replies || []).length} replies
          </small>
        ) : (
          <small className="muted">
            {safeCount(item.openTaskCount)} open linked tasks
          </small>
        )}
      </div>

      <StatusBadge status={item.status} />
    </>
  );
}

export default function SectionWorkspace({
  component,
  components = [],
  data = {},
  permissions,
  ownerName,
  onSelect,
}) {
  const componentId = component.id;

  const feedback = bySection(
    data.feedback,
    componentId
  );

  const currentFeedback = feedback.filter(
    (item) => item.status !== "Superseded"
  );

  const academicFeedback = currentFeedback.filter(
    (item) => item.type !== "clarification"
  );

  const clarifications = currentFeedback.filter(
    (item) => item.type === "clarification"
  );

  const tasks = bySection(
    data.tasks,
    componentId
  );

  const files = bySection(
    data.files,
    componentId
  );

  const history = bySection(
    data.history,
    componentId
  ).sort(
    (a, b) =>
      (Date.parse(b.date) || 0) -
      (Date.parse(a.date) || 0)
  );

  const openTasks = safeCount(
    component.openTaskCount
  );

  const completedTasks = safeCount(
    component.completedTaskCount
  );

  const totalTasks = safeCount(
    component.totalTaskCount
  );

  const progress = Math.min(
    100,
    safeCount(component.progress)
  );

  const unresolvedFeedback = academicFeedback.filter(
    (item) => item.status === "Open"
  ).length;

  const openClarifications = clarifications.filter(
    (item) => item.status === "Open"
  ).length;

  const guidance = getGuidance(
    component,
    permissions,
    openTasks
  );

  const assigneeName = (task) =>
    task.assigneeName ||
    (data.members || []).find(
      (member) => sameId(member.id, task.assignee)
    )?.name ||
    (task.assignee ? "Former member" : "Unassigned");

  return (
    <div className="sx-workspace">
      <div className="sx-toolbar">
        <Link
          className="btn ghost"
          to="/dashboard/components/list"
        >
          ← Back to components
        </Link>

        <label className="sx-selector">
          Component

          <select
            value={componentId}
            onChange={(event) =>
              onSelect(event.target.value)
            }
          >
            {components.map((item) => (
              <option
                key={item.id}
                value={item.id}
              >
                {item.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <section className="sx-hero">
        <div className="sx-hero-top">
          <span className="sx-eyebrow">
            PROJECT SECTION
          </span>

          <StatusBadge status={component.status} />
        </div>

        <h2>{component.name}</h2>

        <p>
          {component.description ||
            "Academic section workspace"}
        </p>

        <div className="sx-hero-meta">
          <div>
            <small>Section type</small>
            <strong>
              {component.type || "Other"}
            </strong>
          </div>

          <div>
            <small>Responsible member</small>
            <strong>{ownerName}</strong>
          </div>

          <div>
            <small>Due date</small>
            <strong>
              {formatDate(component.due)}
            </strong>

            {component.overdue && (
              <span className="sx-overdue">
                Overdue
              </span>
            )}
          </div>
        </div>
      </section>

      <nav
        className="sx-navigation"
        aria-label="Section workspace navigation"
      >
        <a href="#section-overview">Overview</a>
        <a href="#section-feedback">Feedback</a>
        <a href="#section-tasks">Next Actions</a>
        <a href="#section-clarifications">Clarifications</a>
        <a href="#section-submissions">Submissions</a>
        <a href="#section-resources">Resources</a>
        <a href="#section-history">Activity</a>
      </nav>

      <section id="section-overview">
        <div className="sx-metrics">
          <Metric
            label="Automatic progress"
            value={`${progress}%`}
            description="Calculated by the system"
          />

          <Metric
            label="Revision tasks"
            value={`${completedTasks}/${totalTasks}`}
            description={`${openTasks} remaining`}
          />

          <Metric
            label="Open feedback"
            value={unresolvedFeedback}
            description={`${academicFeedback.length} current records`}
          />

          <Metric
            label="Open clarifications"
            value={openClarifications}
            description={`${clarifications.length} current requests`}
          />
        </div>

        <div className="sx-grid">
          <Card title="Section progress">
            <div className="sx-progress">
              <strong>{progress}%</strong>

              <ProgressBar value={progress} />

              <small className="muted">
                {completedTasks} of {totalTasks} tasks completed
              </small>

              {totalTasks === 0 && (
                <small className="muted">
                  {component.status === "Approved"
                    ? "Approved section"
                    : "No tasks yet"}
                </small>
              )}
            </div>

            {component.approvalConflict && (
              <p className="danger" role="status">
                Approved with unfinished tasks
              </p>
            )}

            <div className="sx-approval">
              <span>Adviser approval</span>

              <StatusBadge
                status={
                  component.approval ||
                  "Not Requested"
                }
              />
            </div>
          </Card>

          <Card title="Recommended next step">
            <div className="sx-guidance">
              <h3>{guidance.title}</h3>

              <p className="muted">
                {guidance.text}
              </p>

              {guidance.href && (
                <WorkspaceLink href={guidance.href}>
                  {guidance.label}
                </WorkspaceLink>
              )}
            </div>
          </Card>
        </div>
      </section>

      <div className="sx-grid">
        <section id="section-feedback">
          <Card title="Academic feedback">
            <p className="muted">
              Current instructions and comments associated
              with this section.
            </p>

            <RecordList
              items={academicFeedback}
              empty="No feedback yet."
              render={(item) => (
                <FeedbackRecord item={item} />
              )}
            />

            <div className="sx-actions">
              <Link
                to={sectionRoute("/dashboard/feedback/all", componentId)}
                className="btn ghost small"
              >
                Feedback journal
              </Link>

              {permissions.canRecordFeedback && (
                <Link
                  className="btn small"
                  to={`/dashboard/feedback/add?componentId=${componentId}`}
                >
                  Record feedback
                </Link>
              )}
            </div>
          </Card>
        </section>

        <section id="section-tasks">
          <Card title="Next Actions">
            <p className="muted">
              Revision tasks associated with this section.
            </p>

            <RecordList
              items={tasks}
              empty="No actions yet."
              render={(task) => (
                <>
                  <div className="sx-record-main">
                    <strong className="sx-record-title">
                      {task.title}
                    </strong>

                    {task.description && (
                      <small className="muted">
                        {task.description}
                      </small>
                    )}

                    <small className="muted">
                      {assigneeName(task)}
                      {" · "}
                      Due {formatDate(task.due)}
                    </small>

                    <small className="muted">
                      Priority: {task.priority || "Medium"}
                    </small>

                    {task.overdue && task.status !== "Done" && (
                      <small className="danger">
                        Overdue
                      </small>
                    )}

                    {task.feedbackId && (
                      <Link
                        className="sx-inline-link"
                        to={`/dashboard/feedback/details?id=${task.feedbackId}`}
                      >
                        View related feedback
                      </Link>
                    )}
                  </div>

                  <StatusBadge status={task.status} />
                </>
              )}
            />

            <div className="sx-actions">
              <Link
                to={sectionRoute("/dashboard/team/tasks", componentId)}
                className="btn ghost small"
              >
                {permissions.canCreateTask
                  ? "Manage next actions"
                  : "View revision tasks"}
              </Link>
            </div>
          </Card>
        </section>

        <section id="section-clarifications">
          <Card title="Clarifications">
            <p className="muted">
              Questions and responses related to this
              section's academic requirements.
            </p>

            <RecordList
              items={clarifications}
              empty="No clarification requests yet."
              render={(item) => (
                <FeedbackRecord item={item} />
              )}
            />

            <div className="sx-actions">
              <Link
                className="btn ghost small"
                to={sectionRoute("/dashboard/feedback/clarifications", componentId)}
              >
                Clarification tracker
              </Link>
            </div>
          </Card>
        </section>

        <section id="section-resources">
          <Card title="Connected files & links">
            <p className="muted">
              Supporting documents and references
              associated with this section.
            </p>

            <RecordList
              items={files}
              empty="No files connected yet."
              render={(file) => (
                <div className="sx-record-main">
                  <strong className="sx-record-title">
                    {file.name}
                  </strong>

                  {file.type && (
                    <small className="muted">
                      {file.type}
                    </small>
                  )}
                </div>
              )}
            />

            <div className="sx-actions">
              {permissions.canAccess && (
                <>
                  <Link
                    className="btn ghost small"
                    to={sectionRoute(
                      "/dashboard/files/uploaded",
                      componentId
                    )}
                  >
                    Upload file
                  </Link>

                  <Link
                    className="btn ghost small"
                    to={sectionRoute(
                      "/dashboard/files/links",
                      componentId
                    )}
                  >
                    Add document link
                  </Link>

                  <Link
                    className="btn ghost small"
                    to={sectionRoute(
                      "/dashboard/files/references",
                      componentId
                    )}
                  >
                    Add reference
                  </Link>
                </>
              )}

              <Link
                className="btn ghost small"
                to={sectionRoute(
                  "/dashboard/files/by-component",
                  componentId
                )}
              >
                Manage files
              </Link>
            </div>
          </Card>
        </section>
      </div>

      <section id="section-submissions">
        <SubmissionPanel component={component} />
      </section>

      <section id="section-history">
        <Card title="Section activity & history">
          <p className="muted">
            Recorded changes, feedback, revisions and
            academic review events for this section.
          </p>

          <RecordList
            items={history.slice(0, 10)}
            empty="No recorded section activity yet."
            render={(item) => (
              <>
                <div className="sx-record-main">
                  <strong className="sx-record-title">
                    {item.message || "Recorded activity"}
                  </strong>

                  <small className="muted">
                    {item.author || "System"}
                    {" · "}
                    {formatDate(item.date)}
                  </small>

                  {item.oldValue && item.newValue && (
                    <small className="muted">
                      {item.oldValue} → {item.newValue}
                    </small>
                  )}
                </div>

                <span className="sx-event-type">
                  {item.eventType || item.type || "Activity"}
                </span>
              </>
            )}
          />

          <div className="sx-actions">
            <Link
              className="btn ghost small"
              to={sectionRoute("/dashboard/history/timeline", componentId)}
            >
              View activity history
            </Link>
          </div>
        </Card>
      </section>
    </div>
  );
}