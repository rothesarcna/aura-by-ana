import { Assistant } from "../../pages/feedback/Feedback";
import NextActionSuggestions from "../../pages/feedback/NextActionSuggestions";
import { useProject } from "../../context/ProjectContext";
import { getSectionWorkflow } from "../../utils/sectionWorkflow";
import { sectionRoute } from "../../utils/sectionNavigation";
import { Link, useLocation } from "react-router-dom";
import { getLatestSubmission } from "../../utils/submissionLifecycle";
import { useState, useEffect } from "react";

import {
  Card,
  Empty,
  ProgressBar,
  StatusBadge,
  formatDate,
} from "../ui";

import SubmissionPanel from "./SubmissionPanel";
import TaskStatusControl from "./TaskStatusControl";
import RevisionTaskForm from "./RevisionTaskForm";
import { validateTaskCreation } from "../../utils/feedbackLifecycle";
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

function formatCount(count, singular, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function formatOpenSummary(open, total) {
  return `${open} open / ${total} total`;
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

function GuidedPanel({
  id,
  title,
  summary,
  expanded,
  children,
}) {
  return (
    <section
      id={id}
      className={`sx-guided-panel${expanded ? " is-expanded" : ""}`}
      hidden={!expanded}
    >
      <h3 className="sx-tab-heading">{title}</h3>
      <p className="muted sx-tab-summary">{summary}</p>
      <div
        id={`${id}-content`}
        hidden={!expanded}
        className="sx-panel-content"
      >
        {children}
      </div>
    </section>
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
  const { actions, remote } = useProject();
  const location = useLocation();

  const requestedPanel = new URLSearchParams(
    location.search
  ).get("panel");

  const allowedPanels = [
    "section-feedback",
    "section-clarifications",
    "section-tasks",
    "section-submissions",
    "section-resources",
    "section-history",
  ];

  const selectedPanel = allowedPanels.includes(
    requestedPanel
  )
    ? requestedPanel
    : null;

  const [taskDraft, setTaskDraft] = useState(null);

  useEffect(() => {
    setTaskDraft(null);
  }, [componentId]);

  const canCreateSectionTask =
    permissions.canCreateTask &&
    !validateTaskCreation({
      projectId: data.project?.id,
      components: data.components || components,
      feedbackAll: data.feedbackHistory || [],
      componentId,
    });

  const canCreateLinkedTask = (item) =>
    canCreateSectionTask &&
    item.type === "feedback" &&
    item.status === "Open" &&
    !validateTaskCreation({
      projectId: data.project?.id,
      components: data.components || components,
      feedbackAll: data.feedbackHistory || [],
      componentId,
      feedbackId: item.id,
    });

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

  const workflow = getSectionWorkflow(
    component,
    permissions,
    data.feedback || [],
    data
  );

  const guidance = {
    title: workflow.title,
    text: workflow.description,
    href: `#${workflow.panel}`,
    label: workflow.action,
  };

  const recommendedPanel = workflow.panel;

const [expandedPanel, setExpandedPanel] =
    useState(selectedPanel || "section-submissions");

  useEffect(() => {
    const panel = selectedPanel || "section-submissions";

    setExpandedPanel(panel);

    if (!selectedPanel) return;

    const frame = requestAnimationFrame(() => {
      document
        .getElementById(panel)
        ?.scrollIntoView?.({
          behavior: "smooth",
          block: "start",
        });
    });

    return () => cancelAnimationFrame(frame);
  }, [componentId, selectedPanel]);



  const latest = getLatestSubmission(data.submissions || [], componentId);
  const cycleFeedback = academicFeedback.filter(item => sameId(item.sourceSubmissionId, latest?.id));
  const revisionFeedback = cycleFeedback.length ? cycleFeedback : academicFeedback.filter(item => item.status === "Open");
  const stage = ({ Pending: 0, Submitted: 1, "Under Review": 1, "For Revision": workflow.key === "resubmit" ? 3 : 2, Resubmitted: 3, Approved: 4 })[component.status] ?? 0;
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
          ← Back to Project Sections
        </Link>

        <label className="sx-selector">
          Project Section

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
            {permissions.isAdviser ? "ACADEMIC SUPERVISION" : "PROJECT SECTION"}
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

      <nav className="sx-tabs" aria-label="Section workspace views">
        {[
          ["section-submissions", permissions.isAdviser ? "Submissions" : "Workflow"],
          ["section-feedback", permissions.isAdviser ? "Feedback & Clarifications" : "Feedback"],
          ["section-tasks", permissions.isAdviser ? "Revision Tasks" : "Tasks"],
          ["section-history", "History"],
          ["section-resources", "Resources"],
        ].map(([id, label]) => (
          <button key={id} type="button" className="sx-tab"
            aria-pressed={expandedPanel === id || (id === "section-feedback" && expandedPanel === "section-clarifications")}
            onClick={() => setExpandedPanel(id)}>
            {label}
          </button>
        ))}
      </nav>
      <section id="section-submissions" hidden={expandedPanel !== "section-submissions"} className="sx-flow">
        {!permissions.isAdviser && <ol className="sx-flow-steps" aria-label="Submission workflow">
          {["Submit", "Review", "Revise", "Resubmit", "Approve"].map((label, index) => (
            <li key={label} aria-current={index === stage ? "step" : undefined} className={index === stage ? "current" : ""}>
              <span>{index + 1}</span>{label}
            </li>
          ))}
        </ol>}
        <div className="sx-flow-guidance"><strong>{guidance.title}</strong><p className="muted">{guidance.text}</p></div>
        {component.approvalConflict && <p className="danger">Approved with unfinished tasks</p>}
        <SubmissionPanel component={component} workflowContent={!permissions.isAdviser && component.status === "For Revision" ? (
          <div className="sx-flow-revision">
            <h3>Revision feedback</h3>
            <RecordList items={revisionFeedback} empty="No feedback recorded yet." render={item => <>
              <FeedbackRecord item={item} />
              {canCreateLinkedTask(item) && <button className="btn ghost small" type="button" onClick={() => setTaskDraft({componentId, feedbackId: item.id})}>Create linked task</button>}
            </>} />
            {revisionFeedback.length > 0 && permissions.canAccess && (
              <details className="sx-ai-assistant" key={`${data.project?.id}-${componentId}`}>
                <summary>AI Feedback Assistant <span className="muted">(optional)</span></summary>
                <Assistant componentId={componentId} />
                {remote && revisionFeedback.filter(canCreateLinkedTask).map(item => (
                  <details className="sx-ai-feedback" key={item.id}>
                    <summary>Suggest linked tasks: {item.text || "Feedback"}</summary>
                    <NextActionSuggestions projectId={data.project?.id} feedback={item} existingTasks={data.tasks || []} permissions={permissions} actions={actions} />
                  </details>
                ))}
              </details>
            )}
            {permissions.canRecordFeedback && <Link className="btn ghost small" to={sectionRoute("/dashboard/feedback/add", componentId)}>Record feedback</Link>}
            {taskDraft && sameId(taskDraft.componentId, componentId) && canCreateSectionTask && <RevisionTaskForm key={`${componentId}-${taskDraft.feedbackId}`} permissions={permissions} fixedComponentId={componentId} fixedFeedbackId={taskDraft.feedbackId || ""} onSuccess={() => setTaskDraft(null)} onCancel={() => setTaskDraft(null)} />}
            <h3>Revision tasks</h3>
            <ProgressBar value={totalTasks ? Math.round(completedTasks / totalTasks * 100) : 0} />
            <p className="muted">{completedTasks} of {totalTasks} tasks completed</p>
            <RecordList items={tasks} empty="Create a task from the submission feedback to continue." render={task => <>
              <div className="sx-record-main"><strong>{task.title}</strong><small className="muted">{assigneeName(task)} · Due {formatDate(task.due)} · {task.priority || "Medium"}</small>{task.feedbackId && <Link className="sx-inline-link" to={sectionRoute(`/dashboard/feedback/details?id=${encodeURIComponent(task.feedbackId)}`, componentId)}>Related feedback</Link>}</div>
              <TaskStatusControl task={task} component={component} permissions={permissions} readOnlyContent={<StatusBadge status={task.status} />} />
            </>} />
          </div>
        ) : null} />
      </section>

      <div className="sx-tab-panels">
        <GuidedPanel
        id="section-feedback"
        title="Feedback"
        summary={formatOpenSummary(unresolvedFeedback, academicFeedback.length)}
        expanded={expandedPanel === "section-feedback" || expandedPanel === "section-clarifications"}
      >

          <Card>

            <RecordList
              items={academicFeedback}
              empty="No feedback yet."
              render={(item) => (
                <>
                  <FeedbackRecord item={item} />

                  {canCreateLinkedTask(item) && (
                    <button
                      type="button"
                      className="btn ghost small"
                      onClick={() => {
                        setTaskDraft({
                          componentId,
                          feedbackId: item.id,
                        });

                        setExpandedPanel("section-tasks");
                      }}
                    >
                      Create linked task
                    </button>
                  )}
                </>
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
                  to={sectionRoute("/dashboard/feedback/add", componentId)}
                >
                  Record feedback
                </Link>
              )}
            </div>
          </Card>

      </GuidedPanel>

        <GuidedPanel
        id="section-clarifications"
        title="Clarifications"
        summary={formatOpenSummary(openClarifications, clarifications.length)}
        expanded={expandedPanel === "section-feedback" || expandedPanel === "section-clarifications"}
      >

          <Card>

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

      </GuidedPanel>

        <GuidedPanel
        id="section-tasks"
        title={permissions.isAdviser ? "Revision Tasks" : "Next Actions"}
        summary={openTasks > 0 ? formatCount(openTasks, "remaining task") : totalTasks > 0 ? "All tasks complete" : "No tasks yet"}
        expanded={expandedPanel === "section-tasks"}
      >

          {taskDraft &&
            String(taskDraft.componentId) === String(componentId) &&
            canCreateSectionTask && (
              <RevisionTaskForm
                key={`${componentId}-${taskDraft.feedbackId || "general"}`}
                permissions={permissions}
                fixedComponentId={componentId}
                fixedFeedbackId={taskDraft.feedbackId || ""}
                onSuccess={() => {
                  setTaskDraft(null);
                  setExpandedPanel("section-tasks");
                }}
                onCancel={() => setTaskDraft(null)}
              />
            )}

          <Card>

            <RecordList
              items={tasks}
              empty={permissions.isAdviser ? "No student revision tasks recorded yet." : "No actions yet."}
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
                        to={sectionRoute(`/dashboard/feedback/details?id=${encodeURIComponent(task.feedbackId)}`, componentId)}
                      >
                        View related feedback
                      </Link>
                    )}
                  </div>

                  <TaskStatusControl
                    task={task}
                    component={component}
                    permissions={permissions}
                    readOnlyContent={
                      <StatusBadge status={task.status} />
                    }
                  />
                </>
              )}
            />

            <div className="sx-actions">
              {canCreateSectionTask && !taskDraft && (
                <button
                  type="button"
                  className="btn small"
                  onClick={() =>
                    setTaskDraft({
                      componentId,
                      feedbackId: "",
                    })
                  }
                >
                  Add revision task
                </button>
              )}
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

      </GuidedPanel>

        <GuidedPanel
        id="section-resources"
        title="Resources"
        summary={formatCount(files.length, "connected record")}
        expanded={expandedPanel === "section-resources"}
      >

          <Card>

            <RecordList
              items={files}
              empty="No resources connected yet."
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
              <Link
                className="btn ghost small"
                to={sectionRoute(
                  "/dashboard/files/by-component",
                  componentId
                )}
              >
                {permissions.isAdviser ? "View section resources" : "Manage resource links"}
              </Link>
            </div>
          </Card>

      </GuidedPanel>
      </div>

      <GuidedPanel
        id="section-history"
        title="Activity & History"
        summary={formatCount(history.length, "recorded event")}
        expanded={expandedPanel === "section-history"}
      >

        <Card>

          <RecordList
            items={history}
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

      </GuidedPanel>
    </div>
  );
}
