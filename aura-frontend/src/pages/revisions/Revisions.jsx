
import { useState } from "react";
import { Link } from "react-router-dom";

import { useProject } from "../../context/ProjectContext";

import {
  Card,
  Empty,
  StatusBadge,
  ProgressBar,
  formatDate,
} from "../../components/ui";

import {
  getProjectPermissions,
  TASK_PRIORITIES,
} from "../../utils/projectPermissions";

/* ==========================================
   WORKFLOW CONFIGURATION
========================================== */

const VIEW_STATUS = {
  pending: "Pending",
  submitted: "Submitted",
  "under-review": "Under Review",
  "for-revision": "For Revision",
  resubmitted: "Resubmitted",
  approved: "Approved",
};



const sameId = (a, b) =>
  a != null &&
  b != null &&
  String(a) === String(b);

const succeeded = (result) =>
  result !== null && result !== false;

/* ==========================================
   SHARED HOOKS
========================================== */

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

function useMutation() {
  const { clearError } = useProject();

  const [busy, setBusy] =
    useState(false);

  const [error, setError] =
    useState("");

  const execute = async (action) => {
    if (busy) return false;

    setBusy(true);
    setError("");
    clearError?.();

    try {
      const result = await action();

      if (!succeeded(result)) {
        setError(
          "The operation could not be completed. Please check the error message."
        );

        return false;
      }

      return true;
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Something went wrong. Please try again."
      );

      return false;
    } finally {
      setBusy(false);
    }
  };

  return {
    busy,
    error,
    setError,
    execute,
  };
}

function FormError({ message }) {
  if (!message) return null;

  return (
    <div
      className="alert error full"
      role="alert"
    >
      {message}
    </div>
  );
}

/* ==========================================
   NEW REVISION TASK
========================================== */

function RevisionTask({
  task,
  revision,
}) {
  const {
    actions,
    memberName,
  } = useProject();

  const permissions = usePermissions();

  const {
    busy,
    error,
    execute,
  } = useMutation();

  const done =
    task.status === "Done";

  const canUpdate =
    (revision.status !== "Approved" || !done) && permissions.canUpdateTask(task);

  const toggle = async () => {
    if (!canUpdate) return;

    await execute(() =>
      actions.setTaskStatus(
        task.id,
        done ? "To Do" : "Done"
      )
    );
  };

  return (
    <div
      className="list-row"
      style={{
        alignItems: "flex-start",
        gap: 12,
        flexWrap: "wrap",
      }}
    >
      <label
        className={`task ${
          done ? "done" : ""
        }`}
        style={{ flex: 1 }}
      >
        <input
          type="checkbox"
          checked={done}
          disabled={
            busy || !canUpdate
          }
          onChange={toggle}
          aria-label={`Complete ${task.title}`}
        />

        <span>
          <strong>{task.title}</strong>

          {task.description && (
            <small
              className="muted"
              style={{
                display: "block",
              }}
            >
              {task.description}
            </small>
          )}

          <small
            className="muted"
            style={{
              display: "block",
            }}
          >
            {task.assigneeName ||
              memberName(task.assignee)}

            {" · "}

            {task.priority || "Medium"}

            {task.due
              ? ` · Due ${formatDate(task.due)}`
              : ""}
          </small>

          {task.feedbackId && (
            <Link
              to={`/dashboard/feedback/details?id=${task.feedbackId}`}
              style={{
                display: "block",
              }}
            >
              View related feedback
            </Link>
          )}

          {task.overdue && !done && (
            <small
              className="danger"
              style={{
                display: "block",
              }}
            >
              Overdue
            </small>
          )}

          {!canUpdate && !done && (
            <small
              className="muted"
              style={{
                display: "block",
              }}
            >
              {"Only the owner or assigned member can complete this task."}
            </small>
          )}
        </span>
      </label>

      <StatusBadge status={task.status} />

      {error && (
        <div style={{ width: "100%" }}>
          <FormError message={error} />
        </div>
      )}
    </div>
  );
}

/* ==========================================
   REVISION CARD
========================================== */

function RevisionCard({ revision }) {
  const {
    data,
    actions,
    compName,
    user,
  } = useProject();

  const permissions = usePermissions();

  const {
    busy,
    error,
    setError,
    execute,
  } = useMutation();

  const componentId =
    revision.componentId ||
    revision.id;

  const component = (
    data.components || []
  ).find((item) =>
    sameId(item.id, componentId)
  );

  const tasks = (
    data.tasks || []
  ).filter((task) =>
    sameId(
      task.componentId,
      componentId
    )
  );

  const completed = tasks.filter(
    (task) =>
      task.status === "Done"
  ).length;

  const unfinished =
    tasks.length - completed;

  const taskCompletion = tasks.length
    ? Math.round(
        (completed / tasks.length) * 100
      )
    : 0;

  const sectionProgress = Math.min(
    100,
    Math.max(
      0,
      Number(revision.progress) || 0
    )
  );

  const allDone =
    unfinished === 0;

  const blocked =
    revision.status === "For Revision" &&
    !allDone;

  return (
    <Card
      title={revision.title}
      action={
        <StatusBadge
          status={revision.status}
        />
      }
    >
      <FormError message={error} />

      <p className="muted">
        Component:{" "}

        <Link
          to={`/dashboard/components/details?id=${componentId}`}
        >
          {compName(componentId)}
        </Link>
      </p>

      {component?.description && (
        <p className="muted">
          {component.description}
        </p>
      )}

      {component?.due && (
        <small className="muted">
          Section deadline:{" "}
          {formatDate(component.due)}
        </small>
      )}

      <div style={{ marginTop: 16 }}>
        <h4>
          Revision tasks
          {" ("}
          {completed}/{tasks.length}
          {")"}
        </h4>

        <small className="muted">
          Section progress
        </small>

        <ProgressBar value={sectionProgress} />

        <small className="muted">
          {sectionProgress}% section progress
        </small>

        <small className="muted">
          {taskCompletion}% task completion
        </small>

        {revision.approvalConflict && (
          <div className="alert error" role="status">
            This approved section contains unfinished tasks.
          </div>
        )}
      </div>

      {tasks.length === 0 ? (
        <Empty text="No revision tasks yet." />
      ) : (
        tasks.map((task) => (
          <RevisionTask
            key={task.id}
            task={task}
            revision={revision}
          />
        ))
      )}

      {permissions.canCreateTask && revision.status !== "Approved" && (
        <div className="alert" style={{ marginTop: 12 }}>
          <strong>What should you do next?</strong>

          <p>
            Review the feedback for this section and turn
            the required changes into actionable tasks.
          </p>

          <div className="btn-row">
            <Link
              className="btn small"
              to={`/dashboard/feedback/all?componentId=${componentId}`}
            >
              Review feedback
            </Link>

            <Link
              className="btn ghost small"
              to={`/dashboard/team/tasks?componentId=${componentId}`}
            >
              Create Next Action
            </Link>
          </div>
        </div>
      )}

      {blocked && (
        <div
          className="alert"
          style={{ marginTop: 12 }}
        >
          {permissions.isAdviser ? "Students must complete the remaining" : "Complete the remaining"}{" "}
          {unfinished} revision task(s)
          before resubmitting this section.
        </div>
      )}

      {revision.status === "Approved" && (
        <div
          className="alert"
          style={{ marginTop: 12 }}
        >
          This section is approved. Completed tasks cannot
          be reopened and new tasks cannot be added.
          Authorized members may complete any remaining
          unfinished tasks to repair legacy approval conflicts.
        </div>
      )}

      <div
        className="btn-row"
        style={{ marginTop: 16 }}
      >
        {component && (
          <Link
            className="btn small"
            to={`/dashboard/components/details?id=${componentId}`}
          >
            {permissions.canSubmitComponent(component)
              ? component.status === "For Revision"
                ? "Resubmit work"
                : "Submit work"
              : permissions.canReviewComponent(component)
                ? "Review submission"
                : "View submission history"}
          </Link>
        )}


        <Link
          className="btn ghost small"
          to={`/dashboard/team/tasks?componentId=${componentId}`}
        >
          {permissions.isAdviser ? "View revision tasks" : "View next actions"}
        </Link>

        <Link
          className="btn ghost small"
          to={`/dashboard/feedback/add?componentId=${componentId}`}
        >
          Record feedback
        </Link>
      </div>
    </Card>
  );
}

/* ==========================================
   MAIN REVISION WORKSPACE
========================================== */

export default function Revisions({
  view,
}) {
  const {
    data,
    error,
    selectedProject,
  } = useProject();

  const permissions = usePermissions();

  const revisions =
    data.revisions || [];

  const status =
    VIEW_STATUS[view];

  const projectId =
    selectedProject?.id ||
    data.project?.id;

  const items = status
    ? revisions.filter(
        (revision) =>
          revision.status === status
      )
    : revisions;

  const totalTasks = (
    data.tasks || []
  ).length;

  const completedTasks = (
    data.tasks || []
  ).filter(
    (task) =>
      task.status === "Done"
  ).length;

  const awaitingRevision =
    revisions.filter(
      (revision) =>
        revision.status === "For Revision"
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
      <FormError message={error} />

      <div className="grid-3">
        <Card title="Sections in this view">
          <div className="big-number">
            {items.length}
          </div>
        </Card>

        <Card title="Project tasks completed">
          <div className="big-number">
            {completedTasks}/{totalTasks}
          </div>
        </Card>

        <Card title="Sections for revision">
          <div className="big-number">
            {awaitingRevision}
          </div>
        </Card>
      </div>

      {permissions.canCreateTask && status !== "Approved" && (
        <Card title="Manage required changes">
          <p className="muted">
            Review academic feedback, create Next Actions,
            complete the required changes, and resubmit
            your work when ready.
          </p>

          <div className="btn-row">
            <Link
              className="btn"
              to="/dashboard/feedback/all"
            >
              Review feedback
            </Link>

            <Link
              className="btn ghost"
              to="/dashboard/team/tasks"
            >
              Manage Next Actions
            </Link>
          </div>
        </Card>
      )}

      {items.length === 0 ? (
        <Card>
          <Empty
            text={
              status
                ? `No project sections are currently "${status}".`
                : "No project sections available."
            }
          />

          <Link
            className="btn ghost small"
            to="/dashboard/components/list"
          >
            View project sections
          </Link>
        </Card>
      ) : (
        items.map((revision) => (
          <RevisionCard
            key={`${projectId}-${revision.id}`}
            revision={revision}
          />
        ))
      )}
    </>
  );
}
