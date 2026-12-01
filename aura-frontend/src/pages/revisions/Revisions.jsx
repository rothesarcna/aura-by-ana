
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

const NEXT = {
  Pending: [
    ["Submit", "Submitted"],
  ],

  Submitted: [
    ["Start review", "Under Review"],
  ],

  "Under Review": [
    ["Request revision", "For Revision"],
    ["Approve", "Approved"],
  ],

  "For Revision": [
    ["Resubmit", "Resubmitted"],
  ],

  Resubmitted: [
    ["Start review", "Under Review"],
  ],

  Approved: [],
};

const DECISIONS = new Set([
  "Under Review",
  "For Revision",
  "Approved",
]);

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

function NewRevision() {
  const {
    data,
    actions,
  } = useProject();

  const permissions = usePermissions();

  const components =
    data.components || [];

  const initialForm = () => ({
    componentId: "",
    title: "",
    description: "",
    assignee:
      permissions.defaultAssignee || "",
    due: "",
    priority: "Medium",
  });

  const [open, setOpen] =
    useState(false);

  const [form, setForm] =
    useState(initialForm);

  const {
    busy,
    error,
    setError,
    execute,
  } = useMutation();

  if (!permissions.canCreateTask) {
    return null;
  }

  const set = (key) => (event) => {
    const value = event.target.value;

    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));

    setError("");
  };

  const close = () => {
    setOpen(false);
    setError("");
  };

  const submit = async (event) => {
    event.preventDefault();

    if (!permissions.canCreateTask) {
      return setError(
        "You do not have permission to create revision tasks."
      );
    }

    if (
      !components.some((component) =>
        sameId(
          component.id,
          form.componentId
        )
      )
    ) {
      return setError(
        "Select a valid project section."
      );
    }

    if (!form.title.trim()) {
      return setError(
        "Enter a revision task title."
      );
    }

    const assignee = permissions.isOwner
      ? form.assignee
      : permissions.defaultAssignee;

    if (
      !permissions.canAssignTaskTo(
        assignee
      )
    ) {
      return setError(
        "Choose an eligible registered member."
      );
    }

    const ok = await execute(() =>
      actions.addTask({
        componentId:
          form.componentId,

        title:
          form.title.trim(),

        description:
          form.description.trim(),

        assignee,

        due: form.due,

        priority: form.priority,

        status: "To Do",
      })
    );

    if (ok) {
      setForm(initialForm());
      close();
    }
  };

  if (!open) {
    return (
      <div className="toolbar">
        <button
          className="btn"
          onClick={() => setOpen(true)}
        >
          + New revision
        </button>
      </div>
    );
  }

  if (components.length === 0) {
    return (
      <Card title="New revision">
        <Empty
          text="Create a project section before adding revision tasks."
        />

        <div className="btn-row">
          <Link
            className="btn"
            to="/dashboard/components/list"
          >
            Go to project sections
          </Link>

          <button
            className="btn ghost"
            onClick={close}
          >
            Cancel
          </button>
        </div>
      </Card>
    );
  }

  return (
    <Card title="New revision task">
      <p className="muted">
        Create a revision task connected
        to an existing project section.
        The task will also appear in
        Next Actions.
      </p>

      <form
        className="form row"
        onSubmit={submit}
      >
        <FormError message={error} />

        <label className="full">
          Component *

          <select
            value={form.componentId}
            onChange={set("componentId")}
            disabled={busy}
            required
          >
            <option value="">
              Select a project section
            </option>

            {components.map(
              (component) => (
                <option
                  key={component.id}
                  value={component.id}
                >
                  {component.name}
                </option>
              )
            )}
          </select>
        </label>

        <label className="full">
          Revision title *

          <input
            value={form.title}
            onChange={set("title")}
            placeholder="e.g. Revise Chapter 2 literature review"
            disabled={busy}
            required
          />
        </label>

        <label className="full">
          Description

          <textarea
            rows={3}
            value={form.description}
            onChange={set("description")}
            placeholder="Describe the required revision."
            disabled={busy}
          />
        </label>

        <label>
          Assign to

          <select
            value={
              permissions.isOwner
                ? form.assignee
                : permissions.defaultAssignee
            }
            onChange={set("assignee")}
            disabled={
              busy ||
              !permissions.isOwner
            }
          >
            {permissions.isOwner && (
              <option value="">
                — Unassigned —
              </option>
            )}

            {permissions.assignableMembers.map(
              (member) => (
                <option
                  key={member.id}
                  value={member.id}
                >
                  {member.name}
                </option>
              )
            )}
          </select>

          {!permissions.isOwner && (
            <small className="muted">
              New tasks are assigned
              to your membership.
            </small>
          )}
        </label>

        <label>
          Priority

          <select
            value={form.priority}
            onChange={set("priority")}
            disabled={busy}
          >
            {TASK_PRIORITIES.map(
              (priority) => (
                <option
                  key={priority}
                  value={priority}
                >
                  {priority}
                </option>
              )
            )}
          </select>
        </label>

        <label>
          Deadline

          <input
            type="date"
            value={form.due}
            onChange={set("due")}
            disabled={busy}
          />
        </label>

        <div
          className="btn-row full"
          style={{
            justifyContent: "flex-end",
          }}
        >
          <button
            type="button"
            className="btn ghost"
            onClick={close}
            disabled={busy}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="btn"
            disabled={busy}
          >
            {busy
              ? "Creating..."
              : "Create revision"}
          </button>
        </div>
      </form>
    </Card>
  );
}

/* ==========================================
   ADD TASK TO EXISTING REVISION
========================================== */

function AddTask({ revision }) {
  const { actions } = useProject();

  const permissions = usePermissions();

  const [open, setOpen] =
    useState(false);

  const initialForm = () => ({
    title: "",
    description: "",
    assignee:
      permissions.defaultAssignee || "",
    due: "",
    priority: "Medium",
  });

  const [form, setForm] =
    useState(initialForm);

  const {
    busy,
    error,
    setError,
    execute,
  } = useMutation();

  if (
    !permissions.canCreateTask ||
    revision.status === "Approved"
  ) {
    return null;
  }

  const set = (key) => (event) => {
    const value = event.target.value;

    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));

    setError("");
  };

  const submit = async (event) => {
    event.preventDefault();

    if (!form.title.trim()) {
      return setError(
        "Enter a task title."
      );
    }

    const assignee = permissions.isOwner
      ? form.assignee
      : permissions.defaultAssignee;

    if (
      !permissions.canAssignTaskTo(
        assignee
      )
    ) {
      return setError(
        "You cannot assign tasks to this member."
      );
    }

    const ok = await execute(() =>
      actions.addTask({
        componentId:
          revision.componentId ||
          revision.id,

        title:
          form.title.trim(),

        description:
          form.description.trim(),

        assignee,

        due: form.due,

        priority: form.priority,

        status: "To Do",
      })
    );

    if (ok) {
      setForm(initialForm());
      setOpen(false);
    }
  };

  if (!open) {
    return (
      <button
        className="btn ghost small"
        type="button"
        onClick={() => setOpen(true)}
      >
        + Add revision task
      </button>
    );
  }

  return (
    <form
      className="form row"
      onSubmit={submit}
      style={{ marginTop: 16 }}
    >
      <FormError message={error} />

      <label className="full">
        Task *

        <input
          value={form.title}
          onChange={set("title")}
          placeholder="Add a revision task..."
          disabled={busy}
          required
        />
      </label>

      <label className="full">
        Description

        <textarea
          rows={3}
          value={form.description}
          onChange={set("description")}
          disabled={busy}
        />
      </label>

      <label>
        Assign to

        <select
          value={
            permissions.isOwner
              ? form.assignee
              : permissions.defaultAssignee
          }
          onChange={set("assignee")}
          disabled={
            busy ||
            !permissions.isOwner
          }
        >
          {permissions.isOwner && (
            <option value="">
              — Unassigned —
            </option>
          )}

          {permissions.assignableMembers.map(
            (member) => (
              <option
                key={member.id}
                value={member.id}
              >
                {member.name}
              </option>
            )
          )}
        </select>
      </label>

      <label>
        Priority

        <select
          value={form.priority}
          onChange={set("priority")}
          disabled={busy}
        >
          {TASK_PRIORITIES.map(
            (priority) => (
              <option
                key={priority}
                value={priority}
              >
                {priority}
              </option>
            )
          )}
        </select>
      </label>

      <label>
        Deadline

        <input
          type="date"
          value={form.due}
          onChange={set("due")}
          disabled={busy}
        />
      </label>

      <div className="btn-row full">
        <button
          className="btn ghost small"
          type="button"
          disabled={busy}
          onClick={() => {
            setOpen(false);
            setError("");
          }}
        >
          Cancel
        </button>

        <button
          className="btn small"
          type="submit"
          disabled={busy}
        >
          {busy
            ? "Adding..."
            : "Add task"}
        </button>
      </div>
    </form>
  );
}

/* ==========================================
   REVISION TASK ITEM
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

  /*
   * Preserve the existing adviser review
   * workflow until FIX-007.
   *
   * Academic roles are not reliable
   * authorization credentials.
   *
   * The backend must validate every
   * review decision.
   */

  const hasKnownAdviser = (
    data.members || []
  ).some(
    (member) =>
      member.registered &&
      member.active !== false &&
      (
        member.accountRole === "adviser" ||
        member.userRole === "adviser"
      )
  );

  const canDecide =
    permissions.canAccess &&
    (
      !hasKnownAdviser ||
      user?.role === "adviser"
    );

  const availableTransitions = (
    NEXT[revision.status] || []
  ).filter(
    ([, next]) =>
      permissions.canAccess &&
      (
        !DECISIONS.has(next) ||
        canDecide
      )
  );

  const blocked =
    revision.status === "For Revision" &&
    !allDone;

  const changeStatus = async (next) => {
    if (
      !availableTransitions.some(
        ([, status]) => status === next
      )
    ) {
      return setError(
        "This status transition is not available."
      );
    }

    if (
      next === "Resubmitted" &&
      !allDone
    ) {
      return setError(
        "Complete all revision tasks before resubmitting."
      );
    }

    if (
      next === "Approved" &&
      !allDone
    ) {
      return setError(
        "Complete all outstanding revision tasks before approval."
      );
    }

    if (
      next === "Approved" &&
      !window.confirm(
        `Approve "${revision.title}"?`
      )
    ) {
      return;
    }

    await execute(() =>
      actions.setRevisionStatus(
        revision.id,
        next
      )
    );
  };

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

      {revision.status !== "Approved" && (
        <AddTask revision={revision} />
      )}

      {blocked && (
        <div
          className="alert"
          style={{ marginTop: 12 }}
        >
          Complete the remaining{" "}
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
        {availableTransitions.map(
          ([label, next]) => {
            const disabled =
              busy ||
              (
                next === "Resubmitted" &&
                !allDone
              ) ||
              (
                next === "Approved" &&
                !allDone
              );

            return (
              <button
                key={next}
                className="btn small"
                disabled={disabled}
                title={
                  disabled && !busy
                    ? "Complete all revision tasks first."
                    : ""
                }
                onClick={() =>
                  changeStatus(next)
                }
              >
                {busy
                  ? "Saving..."
                  : label}
              </button>
            );
          }
        )}

        <Link
          className="btn ghost small"
          to="/dashboard/team/tasks"
        >
          View next actions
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

      {status !== "Approved" && (
        <NewRevision
          key={`${projectId}-${view}`}
        />
      )}

      {items.length === 0 ? (
        <Card>
          <Empty
            text={
              status
                ? `No revisions are currently "${status}".`
                : "No revisions available."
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
