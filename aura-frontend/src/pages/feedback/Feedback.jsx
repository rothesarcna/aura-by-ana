import Modal from "../../components/common/Modal";
import { filterSectionRecords, sectionRoute } from "../../utils/sectionNavigation";
import { useSectionContext } from "../../components/common/SectionContextBar";

import { useState } from "react";

import {
  Link,
  useNavigate,
  useSearchParams,
} from "react-router-dom";

import { useProject } from "../../context/ProjectContext";

import {
  Card,
  EMPTY_FILTER,
  Empty,
  FilterBar,
  StatusBadge,
  formatDate,
  inDates,
} from "../../components/ui";

import {
  getProjectPermissions,
  TASK_STATUSES,
  TASK_PRIORITIES,
} from "../../utils/projectPermissions";

import {
  getFeedbackVersions,
  getLinkedTasks,
  validateFeedbackEdit,
  validateFeedbackStatus,
  validateTaskCreation,
} from "../../utils/feedbackLifecycle";

import { projectApi } from "../../services/projectApi";

import {
  getReviewSourceLabel,
} from "../../utils/submissionLifecycle";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import {
  Sparkles,
  FileText,
  AlignLeft,
  Search,
  ListChecks,
  Check,
  Pencil,
  X,
  LoaderCircle,
  Copy,
  Save,
} from "lucide-react";

import ClarificationTracker from "./ClarificationTracker";
import NextActionSuggestions from "./NextActionSuggestions";

import "./FeedbackAssistant.css";

/* ==========================================
   SHARED HELPERS
========================================== */

const sameId = (a, b) =>
  a != null &&
  b != null &&
  String(a) === String(b);

const successful = (result) =>
  result !== null && result !== false;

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

  const [saving, setSaving] =
    useState(false);

  const [error, setError] =
    useState("");

  const execute = async (action) => {
    if (saving) return null;

    setSaving(true);
    setError("");
    clearError?.();

    try {
      const result = await action();

      if (!successful(result)) {
        setError(
          "Unable to complete the operation. Please check the error message."
        );

        return null;
      }

      return result ?? true;
    } catch (err) {
      setError(
        err?.message ||
          "Something went wrong. Please try again."
      );

      return null;
    } finally {
      setSaving(false);
    }
  };

  return {
    saving,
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
   FEEDBACK VERSION HISTORY
========================================== */

function versionsOf(feedback, all = []) {
  return getFeedbackVersions(feedback, all);
}

function linkedTasksOf(feedback, history, tasks) {
  return getLinkedTasks(
    feedback,
    history,
    tasks,
    {
      includeVersions:
        feedback?.status !== "Superseded",
    }
  );
}

/* ==========================================
   FEEDBACK LIST
========================================== */

function FeedbackList({ items }) {
  const { compName, data } = useProject();

  const tasks = data.tasks || [];
  const history = data.feedbackHistory || [];

  if (!items.length) {
    return (
      <Card>
        <Empty text="No items to show." />
      </Card>
    );
  }

  return (
    <Card>
      {items.map((feedback) => {
        const linkedTasks = linkedTasksOf(
          feedback,
          history,
          tasks
        );

        const completed =
          linkedTasks.filter(
            (task) => task.status === "Done"
          ).length;

        const replies =
          feedback.replies || [];

        return (
          <Link
            key={feedback.id}
            to={sectionRoute(`/dashboard/feedback/details?id=${feedback.id}`, feedback.componentId)}
            className="feedback-row"
          >
            <div className="fb-top">
              <StatusBadge
                status={
                  feedback.type ===
                  "clarification"
                    ? "Clarification"
                    : "Feedback"
                }
              />

              <StatusBadge
                status={feedback.status}
              />

              {feedback.version > 1 && (
                <span className="chip">
                  v{feedback.version}
                </span>
              )}

              <span className="chip">
                {compName(
                  feedback.componentId
                )}
              </span>

              {feedback.possibleConflicts
                ?.length > 0 && (
                <span
                  className="chip"
                  style={{
                    background: "#fee2e2",
                    color: "#991b1b",
                  }}
                >
                  Possible conflicting feedback
                </span>
              )}

              {feedback.type === "feedback" &&
                feedback.status === "Open" &&
                linkedTasks.length === 0 && (
                  <span
                    className="chip"
                    style={{
                      background: "#fef3c7",
                      color: "#92400e",
                    }}
                  >
                    No next action yet
                  </span>
                )}

              {linkedTasks.length > 0 && (
                <span className="chip">
                  {completed}/
                  {linkedTasks.length} actions
                  completed
                </span>
              )}
            </div>

            <p>{feedback.text}</p>

            <small className="muted">
              {feedback.author}
              {" · "}
              {formatDate(feedback.date)}
              {" · "}
              {replies.length}{" "}
              {replies.length === 1
                ? "reply"
                : "replies"}
            </small>
          </Link>
        );
      })}
    </Card>
  );
}

/* ==========================================
   ADD FEEDBACK
========================================== */

function AddFeedback() {
  const { data, actions, user } =
    useProject();

  const permissions = usePermissions();

  const navigate = useNavigate();

  const [params] = useSearchParams();

  const requestedComponent =
    params.get("componentId");

  const {
    componentId: scopedComponentId,
    invalid: invalidSection,
  } = useSectionContext();

  const initialComponent =
    (data.components || []).find(
      (component) =>
        !component.archived &&
        sameId(
          component.id,
          requestedComponent
        )
    );

  const [form, setForm] = useState({
    componentId:
      initialComponent?.id || "",
    type: "feedback",
    givenBy: permissions.isAdviser ? user?.fullName || "" : data.project?.adviser || "",
    text: "",
  });

  const {
    saving,
    error,
    setError,
    execute,
  } = useMutation();

  const components =
    (data.components || []).filter(
      (component) =>
        !component.archived &&
        (
          !scopedComponentId ||
          sameId(component.id, scopedComponentId)
        )
    );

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

    if (invalidSection) {
      return setError(
        "The selected project section is unavailable."
      );
    }

    if (!permissions.canRecordFeedback) {
      return setError(
        "You do not have permission to record feedback."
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
        "Choose a valid project section."
      );
    }

    if (!form.text.trim()) {
      return setError(
        "Please write the feedback or question."
      );
    }

    const result = await execute(() =>
      actions.addFeedback({
        ...form,
        givenBy: permissions.isAdviser || form.type === "clarification" ? user?.fullName || "" : form.givenBy.trim(),
        text: form.text.trim(),
      })
    );

    if (successful(result)) {
      navigate(
        sectionRoute(
          result?.id
            ? `/dashboard/feedback/details?id=${result.id}`
            : "/dashboard/feedback/all",
          scopedComponentId
        )
      );
    }
  };

  if (!permissions.canRecordFeedback) {
    return (
      <Card>
        <Empty text="Project access is required to record feedback." />
      </Card>
    );
  }

  if (components.length === 0) {
    return (
      <Card title="Record new feedback">
        <Empty text="Create a project section before recording feedback." />

        <Link
          className="btn"
          to="/dashboard/components/list"
        >
          Go to project sections
        </Link>
      </Card>
    );
  }

  return (
    <Card title="Record new feedback">
      <form
        className="form"
        onSubmit={submit}
      >
        <FormError message={error} />

        <label>
          Project section *

          <select
            value={form.componentId}
            onChange={set("componentId")}
            disabled={saving || Boolean(scopedComponentId)}
            required
          >
            <option value="">
              Select a project section
            </option>

            {components.map((component) => (
              <option
                key={component.id}
                value={component.id}
              >
                {component.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Type

          <select
            value={form.type}
            disabled={saving}
            onChange={(event) => {
              const type =
                event.target.value;

              setForm((previous) => ({
                ...previous,
                type,
                givenBy:
                  type === "clarification"
                    ? user?.fullName || ""
                    : data.project?.adviser ||
                      "",
              }));
            }}
          >
            <option value="feedback">
              Feedback received
            </option>

            {permissions.canModifyWork && (
              <option value="clarification">
                Clarification request
              </option>
            )}
          </select>
        </label>

        <label>
          {form.type === "clarification"
            ? "Asked by"
            : "Given by"}

          <input
            value={permissions.isAdviser || form.type === "clarification" ? user?.fullName || "" : form.givenBy}
            onChange={set("givenBy")}
            disabled={saving}
            readOnly={permissions.isAdviser || form.type === "clarification"}
          />
        </label>

        <label>
          Details *

          <textarea
            rows={5}
            value={form.text}
            onChange={set("text")}
            disabled={saving}
            required
            placeholder="What needs to change, or what do you need clarified?"
          />
        </label>

        <div className="btn-row">
          <Link
            className="btn ghost"
            to={sectionRoute(
              "/dashboard/feedback/all",
              scopedComponentId
            )}
          >
            Cancel
          </Link>

          <button
            className="btn"
            type="submit"
            disabled={saving}
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </Card>
  );
}

/* ==========================================
   NEXT ACTION SYSTEM
========================================== */

function NextActions({
  feedback,
  chainIds,
  readOnly,
}) {
  const {
    data,
    actions,
    memberName,
  } = useProject();

  const permissions = usePermissions();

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

  const [creationMode, setCreationMode] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [busyTask, setBusyTask] =
    useState(null);

  const {
    saving,
    error,
    setError,
    execute,
  } = useMutation();

  const component = (data.components || []).find(
    (item) => sameId(item.id, feedback.componentId)
  );

  const approved =
    component?.status === "Approved";

  const tasks = linkedTasksOf(
    feedback,
    data.feedbackHistory || [],
    data.tasks || []
  );

  const creationError = validateTaskCreation({
    projectId: data.project?.id,
    componentId: feedback.componentId,
    feedbackId: feedback.id,
    components: data.components || [],
    feedbackAll: data.feedbackHistory || [],
  });

  const canChangeStatus = (task) =>
    permissions.canUpdateTask(task) &&
    Boolean(component) &&
    (!approved || task.status !== "Done");

  const canArchive =
    permissions.canDeleteTask &&
    Boolean(component) &&
    !approved;

  const completed = tasks.filter(
    (task) => task.status === "Done"
  ).length;

  const canCreate =
    !readOnly &&
    !creationError &&
    permissions.canCreateTask;

  const set = (key) => (event) => {
    const value = event.target.value;

    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));

    setError("");
  };

  const add = async (event) => {
    event.preventDefault();

    if (!canCreate) return;

    if (!form.title.trim()) {
      return setError(
        "Describe the action to take."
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
        "You cannot assign tasks to the selected member."
      );
    }

    const result = await execute(() =>
      actions.addTask({
        title: form.title.trim(),
        description:
          form.description.trim(),
        assignee,
        due: form.due,
        priority: form.priority,
        status: "To Do",
        componentId:
          feedback.componentId,
        feedbackId: feedback.id,
      })
    );

    if (successful(result)) {
      setForm(initialForm());
    }
  };

  const changeStatus = async (
    task,
    status
  ) => {
    if (
      !canChangeStatus(task) ||
      (approved && status !== "Done") ||
      busyTask !== null
    ) {
      return;
    }

    setBusyTask(task.id);

    try {
      await execute(() =>
        actions.setTaskStatus(
          task.id,
          status
        )
      );
    } finally {
      setBusyTask(null);
    }
  };

  const archiveTask = async (task) => {
    if (
      !canArchive ||
      busyTask !== null
    ) {
      return;
    }

    if (
      !window.confirm(
        `Archive "${task.title}"?`
      )
    ) {
      return;
    }

    setBusyTask(task.id);

    try {
      await execute(() =>
        actions.deleteTask(task.id)
      );
    } finally {
      setBusyTask(null);
    }
  };

  return (
    <Card
      title={`Next actions (${completed}/${tasks.length} done)`}
    >
      <FormError message={error} />

      {tasks.length === 0 && (
        <Empty
          text={
            readOnly
              ? "No actions are linked to this feedback history."
              : "Create revision tasks from this feedback using AI suggestions or manual entry."
          }
        />
      )}

      {tasks.map((task) => {
        const canUpdate =
          canChangeStatus(task);

        return (
          <div
            key={task.id}
            className="list-row"
            style={{
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <div
              style={{
                flex: 1,
                minWidth: 160,
              }}
            >
              <strong>{task.title}</strong>

              {task.description && (
                <p className="muted">
                  {task.description}
                </p>
              )}

              <small
                className="muted"
                style={{
                  display: "block",
                }}
              >
                {task.priority}
                {" · "}
                {memberName(task.assignee)}
                {" · "}
                {task.due
                  ? `Due ${formatDate(task.due)}`
                  : "No deadline"}
              </small>

              {!sameId(
                task.feedbackId,
                feedback.id
              ) && (
                <small className="muted">
                  Linked to another version
                </small>
              )}

              {task.overdue &&
                task.status !== "Done" && (
                  <small
                    className="danger"
                    style={{
                      display: "block",
                    }}
                  >
                    Overdue
                  </small>
                )}
            </div>

            {canUpdate ? (
              <select
                aria-label={`Status for ${task.title}`}
                value={task.status}
                disabled={
                  saving || aiBusy ||
                  busyTask !== null
                }
                onChange={(event) =>
                  changeStatus(
                    task,
                    event.target.value
                  )
                }
              >
                {TASK_STATUSES.filter(
                  (status) =>
                    !approved ||
                    status === task.status ||
                    status === "Done"
                ).map(
                  (status) => (
                    <option
                      key={status}
                      value={status}
                    >
                      {status}
                    </option>
                  )
                )}
              </select>
            ) : (
              <StatusBadge
                status={task.status}
              />
            )}

            {canArchive && (
                <button
                  type="button"
                  className="btn ghost small danger"
                  disabled={
                    saving || aiBusy ||
                    busyTask !== null
                  }
                  onClick={() =>
                    archiveTask(task)
                  }
                >
                  Archive
                </button>
              )}
          </div>
        );
      })}

      {!canCreate &&
        creationError &&
        permissions.canCreateTask && (
          <p className="muted">
            {creationError}
          </p>
        )}

      {canCreate && (
        <div className="btn-row aura-action-switch">
          {feedback.type === "feedback" && (
            <button type="button" className="btn ghost"
              aria-expanded={creationMode !== "manual"}
              disabled={saving || aiBusy || busyTask !== null}
              onClick={() => setCreationMode("")}>
              AI suggestions
            </button>
          )}
          <button type="button" className="btn ghost"
            aria-expanded={creationMode === "manual"}
            disabled={saving || aiBusy || busyTask !== null}
            onClick={() => setCreationMode(mode => mode === "manual" ? "" : "manual")}>
            Create manually
          </button>
        </div>
      )}

      {canCreate && feedback.type === "feedback" && creationMode !== "manual" && (
        <NextActionSuggestions
          key={`${data.project?.id}-${feedback.id}`}
          projectId={data.project?.id}
          feedback={feedback}
          existingTasks={(data.tasks || []).filter(
            (task) =>
              sameId(
                task.componentId,
                feedback.componentId
              )
          )}
          permissions={permissions}
          actions={actions}
          disabled={saving || busyTask !== null}
          onBusyChange={setAiBusy}
        />
      )}

      {canCreate && creationMode === "manual" && (
        <form
          className="form aura-action-form"
          onSubmit={add}
        >
          <label className="full">
            Manual action *

            <input
              value={form.title}
              onChange={set("title")}
              disabled={saving}
              required
              placeholder="e.g. Rewrite the research objectives"
            />
          </label>

          <label className="full">
            Description

            <textarea
              rows={3}
              value={form.description}
              onChange={set("description")}
              disabled={saving}
              placeholder="Describe the expected changes or deliverables."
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
                saving ||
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
                New tasks are assigned to you.
              </small>
            )}
          </label>

          <label>
            Priority

            <select
              value={form.priority}
              onChange={set("priority")}
              disabled={saving}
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
            Due date

            <input
              type="date"
              value={form.due}
              onChange={set("due")}
              disabled={saving}
            />
          </label>

          <div className="full">
            <small className="muted">
              This task will automatically be
              linked to this feedback and its
              project section.
            </small>
          </div>

          <div className="btn-row full">
            <button
              className="btn"
              type="submit"
              disabled={saving}
            >
              {saving
                ? "Saving..."
                : "Add manual action"}
            </button>

            <Link
              className="btn ghost"
              to={sectionRoute("/dashboard/team/tasks", feedback.componentId)}
            >
              View section tasks
            </Link>
          </div>
        </form>
      )}

      {(canCreate && creationMode !== "manual" || !canCreate && tasks.length > 0) && (
        <Link
          className="btn ghost small"
          to={sectionRoute("/dashboard/team/tasks", feedback.componentId)}
        >
          View section tasks
        </Link>
      )}
    </Card>
  );
}

/* ==========================================
   RECORD CHANGES
========================================== */

function ChangesMade({
  feedback,
  chainIds,
  readOnly,
}) {
  const { data, actions } = useProject();

  const permissions = usePermissions();

  const [text, setText] = useState("");
  const [taskId, setTaskId] = useState("");

  const {
    saving,
    error,
    setError,
    execute,
  } = useMutation();

  const linkedIds = new Set(
    chainIds.map(String)
  );

  const recorded = (
    data.history || []
  ).filter(
    (history) =>
      String(history.type).toLowerCase() ===
        "revision" &&
      linkedIds.has(
        String(history.feedbackId)
      )
  );

  const availableTasks = (
    data.tasks || []
  ).filter(
    (task) =>
      sameId(
        task.feedbackId,
        feedback.id
      ) &&
      permissions.canUpdateTask(task)
  );

  const canRecord =
    permissions.canRecordRevision &&
    (data.components || []).some(
      (component) =>
        sameId(component.id, feedback.componentId) &&
        !component.archived
    );

  const save = async (event) => {
    event.preventDefault();

    if (!canRecord) return;

    if (!text.trim()) {
      return setError(
        "Describe the changes you made."
      );
    }

    if (
      taskId &&
      !availableTasks.some((task) =>
        sameId(task.id, taskId)
      )
    ) {
      return setError(
        "Choose a valid task."
      );
    }

    const result = await execute(() =>
      actions.recordRevision({
        feedbackId: feedback.id,
        componentId:
          feedback.componentId,
        taskId: taskId || undefined,
        summary: text.trim(),
      })
    );

    if (successful(result)) {
      setText("");
      setTaskId("");
    }
  };

  return (
    <Card title="Changes made for this feedback">
      <FormError message={error} />

      {recorded.length === 0 && (
        <Empty text="No changes recorded yet." />
      )}

      {recorded.map((history) => (
        <div
          key={history.id}
          className="reply"
        >
          <b>{history.author}</b>

          {" "}

          <small className="muted">
            {formatDate(history.date)}
          </small>

          <p>{history.message}</p>
        </div>
      ))}

      {canRecord && (
        <form
          className="form"
          onSubmit={save}
        >
          {availableTasks.length > 0 && (
            <label>
              Related task (optional)

              <select
                value={taskId}
                disabled={saving}
                onChange={(event) =>
                  setTaskId(
                    event.target.value
                  )
                }
              >
                <option value="">
                  General revision
                </option>

                {availableTasks.map(
                  (task) => (
                    <option
                      key={task.id}
                      value={task.id}
                    >
                      {task.title}
                    </option>
                  )
                )}
              </select>
            </label>
          )}

          <label>
            Revision summary *

            <textarea
              rows={3}
              value={text}
              disabled={saving}
              required
              onChange={(event) =>
                setText(event.target.value)
              }
              placeholder="What did you change in response to this feedback?"
            />
          </label>

          <button
            className="btn"
            type="submit"
            disabled={saving}
          >
            {saving
              ? "Recording..."
              : "Record change"}
          </button>
        </form>
      )}
    </Card>
  );
}

/* ==========================================
   REVISE FEEDBACK
========================================== */

function ReviseFeedback({
  feedback,
  onRevised,
}) {
  const { actions } = useProject();

  const permissions = usePermissions();

  const [open, setOpen] =
    useState(false);

  const [text, setText] =
    useState(feedback.text);

  const [reason, setReason] =
    useState("");

  const {
    saving,
    error,
    setError,
    execute,
  } = useMutation();

  if (
    !permissions.canReviseFeedback(feedback) ||
    feedback.status === "Superseded"
  ) {
    return null;
  }

  const save = async (event) => {
    event.preventDefault();

    if (!text.trim()) {
      return setError(
        "Enter the updated instructions."
      );
    }

    if (
      text.trim() === feedback.text.trim()
    ) {
      return setError(
        "The new instructions must differ from the existing version."
      );
    }

    const next = await execute(() =>
      actions.reviseFeedback(
        feedback.id,
        {
          text: text.trim(),
          reason: reason.trim(),
        }
      )
    );

    if (next?.id) {
      setOpen(false);
      setReason("");
      onRevised(next.id);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        className="btn ghost small"
        onClick={() => {
          setText(feedback.text);
          setOpen(true);
        }}
      >
        Instructions changed?
      </button>
    );
  }

  return (
    <Modal title="Revise feedback" busy={saving} onClose={() => setOpen(false)}>
    <form
      className="form"
      onSubmit={save}
    >
      <FormError message={error} />

      <label>
        New instructions *

        <textarea
          rows={4}
          value={text}
          disabled={saving}
          required
          onChange={(event) =>
            setText(event.target.value)
          }
        />
      </label>

      <label>
        Why did they change? (optional)

        <input
          value={reason}
          disabled={saving}
          onChange={(event) =>
            setReason(event.target.value)
          }
          placeholder="e.g. Updated instructions after consultation"
        />
      </label>

      <small className="muted">
        The existing instructions will remain
        in version history. Linked tasks are
        preserved and are not automatically
        reassigned or deleted.
      </small>

      <div className="btn-row">
        <button
          type="button"
          className="btn ghost"
          disabled={saving}
          onClick={() => setOpen(false)}
        >
          Cancel
        </button>

        <button
          type="submit"
          className="btn"
          disabled={saving}
        >
          {saving
            ? "Saving..."
            : "Save as new version"}
        </button>
      </div>
    </form>
    </Modal>
  );
}

/* ==========================================
   CLARIFICATION REQUEST
========================================== */

function FlagUnclear({ feedback }) {
  const { actions, user } = useProject();

  const permissions = usePermissions();

  const [open, setOpen] =
    useState(false);

  const [question, setQuestion] =
    useState("");

  const {
    saving,
    error,
    setError,
    execute,
  } = useMutation();

  if (
    !permissions.canRequestClarification ||
    feedback.status === "Superseded"
  ) {
    return null;
  }

  const save = async (event) => {
    event.preventDefault();

    if (!question.trim()) {
      return setError(
        "Write your clarification question."
      );
    }

    const result = await execute(() =>
      actions.addFeedback({
        componentId:
          feedback.componentId,
        type: "clarification",
        givenBy: user?.fullName || "",
        text: question.trim(),
        clarifiesFeedbackId:
          feedback.id,
      })
    );

    if (successful(result)) {
      setQuestion("");
      setOpen(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        className="btn ghost small"
        onClick={() => setOpen(true)}
      >
        Flag as unclear
      </button>
    );
  }

  return (
    <form
      className="form"
      onSubmit={save}
    >
      <FormError message={error} />

      <label>
        Clarification question *

        <textarea
          rows={3}
          value={question}
          disabled={saving}
          required
          onChange={(event) =>
            setQuestion(
              event.target.value
            )
          }
          placeholder="What is unclear or conflicting?"
        />
      </label>

      <div className="btn-row">
        <button
          type="button"
          className="btn ghost small"
          disabled={saving}
          onClick={() => setOpen(false)}
        >
          Cancel
        </button>

        <button
          className="btn small"
          type="submit"
          disabled={saving}
        >
          {saving
            ? "Recording..."
            : "Record question"}
        </button>
      </div>

      <small className="muted">
        Your question will appear in the
        Clarification Tracker and remain
        connected to this feedback.
      </small>
    </form>
  );
}

/* ==========================================
   AI FEEDBACK ASSISTANT
========================================== */

const ASSISTANT_MODES = [
  {
    id: "summarize",
    label: "Summarize",
    icon: FileText,
    description:
      "Get the key points from your feedback.",
  },
  {
    id: "simplify",
    label: "Simplify",
    icon: AlignLeft,
    description:
      "Understand feedback in simpler language.",
  },
  {
    id: "patterns",
    label: "Find patterns",
    icon: Search,
    description:
      "Identify recurring issues and mistakes.",
  },
  {
    id: "plan",
    label: "Suggest actions",
    icon: ListChecks,
    description:
      "Turn feedback into manageable revision steps.",
  },
];

const SUGGESTION_STATUS = {
  PENDING: "Pending review",
  ACCEPTED: "Accepted",
  EDITED: "Edited",
  REJECTED: "Rejected",
};

export function Assistant({ componentId = "" }) {
  const { data, remote } = useProject();

  const permissions = usePermissions();

  const [suggestion, setSuggestion] =
    useState(null);

  const [text, setText] =
    useState("");

  const [busy, setBusy] =
    useState(false);

  const [reviewing, setReviewing] =
    useState(false);

  const [error, setError] =
    useState("");

  const [activeMode, setActiveMode] =
    useState("");

  const [editing, setEditing] =
    useState(false);

  const [copied, setCopied] =
    useState(false);

  const projectId = data.project?.id;

  if (!permissions.canAccess) {
    return null;
  }

  if (!remote || !projectId) {
    return (
      <Card title="Feedback Assistant">
        <p className="muted" role="status">
          The AI assistant requires an active project
          and a connection to the server.
        </p>
      </Card>
    );
  }

  const selectedMode =
    ASSISTANT_MODES.find(
      (mode) => mode.id === activeMode
    );

  const ask = async (mode) => {
    if (busy || reviewing) return;

    setBusy(true);
    setError("");
    setActiveMode(mode);
    setSuggestion(null);
    setText("");
    setEditing(false);
    setCopied(false);

    try {
      const result =
        await projectApi.askAssistant(
          projectId,
          mode,
          componentId
        );

      setSuggestion(result);
      setText(result.text || "");
    } catch (err) {
      setError(
        err?.response?.data?.error ||
          err?.response?.data?.message ||
          (err?.code === "ECONNABORTED"
            ? "The AI request timed out. Please try again or continue manually."
            : err?.message) ||
          "The assistant is not available right now."
      );
    } finally {
      setBusy(false);
    }
  };

  const review = async (status) => {
    if (
      !suggestion ||
      busy ||
      reviewing
    ) {
      return;
    }

    if (
      status === "EDITED" &&
      !text.trim()
    ) {
      setError(
        "Your edited suggestion cannot be empty."
      );

      return;
    }

    setReviewing(true);
    setError("");

    try {
      const result =
        await projectApi.reviewSuggestion(
          projectId,
          suggestion.id,
          status,
          status === "EDITED"
            ? text.trim()
            : suggestion.text
        );

      setSuggestion(result);
      setText(result.text || "");
      setEditing(false);
      setCopied(false);
    } catch (err) {
      setError(
        err?.response?.data?.error ||
          err?.response?.data?.message ||
          err?.message ||
          "Could not save your decision."
      );
    } finally {
      setReviewing(false);
    }
  };

  const copySuggestion = async () => {
    if (!suggestion) return;

    try {
      await navigator.clipboard.writeText(
        editing ? text : suggestion.text
      );

      setCopied(true);
    } catch {
      setError(
        "Could not copy the suggestion."
      );
    }
  };

  const cancelEdit = () => {
    setText(suggestion?.text || "");
    setEditing(false);
    setError("");
    setCopied(false);
  };

  const status =
    suggestion?.status || "PENDING";

  return (
    <Card>
      <section className="feedback-assistant">
        <div className="fa-header">
          <div className="fa-header-icon">
            <Sparkles size={23} />
          </div>

          <div className="fa-heading">
            <h3>Feedback Assistant</h3>

            <p>
              {componentId
                ? "Analyze open academic feedback in this section."
                : "Analyze open academic feedback across this project."}
              {" "}
              Review AI suggestions before applying them.
            </p>
          </div>

          <span className="fa-ai-label">
            <Sparkles size={12} />
            AI-powered
          </span>
        </div>

        <div className="fa-modes">
          {ASSISTANT_MODES.map((mode) => {
            const Icon = mode.icon;

            return (
              <button
                key={mode.id}
                type="button"
                className={`fa-mode ${
                  activeMode === mode.id
                    ? "active"
                    : ""
                }`}
                disabled={
                  busy ||
                  reviewing ||
                  editing
                }
                onClick={() => ask(mode.id)}
                aria-pressed={
                  activeMode === mode.id
                }
              >
                <Icon size={17} />

                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <div
            className="fa-error"
            role="alert"
          >
            {error}
          </div>
        )}

        {!suggestion &&
          !busy &&
          !error && (
            <div className="fa-empty">
              <div className="fa-empty-icon">
                <Sparkles size={26} />
              </div>

              <h4>
                Make every revision count
              </h4>

              <p>
                Choose an action above to
                receive AI-assisted insights
                based on {componentId
                  ? "this section's feedback and tasks."
                  : "your project's feedback, tasks, and progress."}
              </p>
            </div>
          )}

        {busy && (
          <div
            className="fa-loading"
            role="status"
            aria-live="polite"
          >
            <LoaderCircle
              size={30}
              className="fa-spinner"
            />

            <h4>
              Analyzing your feedback...
            </h4>

            <p>
              {componentId
                ? "Preparing insights for this section."
                : "Preparing insights for your project."}
            </p>

            <div className="fa-loading-lines">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}

        {suggestion && !busy && (
          <div className="fa-result">
            <div className="fa-result-header">
              <div>
                <h4>
                  {selectedMode?.label ||
                    "Assistant suggestion"}
                </h4>

                <small className="muted">
                  {selectedMode?.description}
                </small>
              </div>

              <span
                className={`fa-status ${status.toLowerCase()}`}
              >
                {SUGGESTION_STATUS[status] ||
                  status}
              </span>
            </div>

            <div className="fa-result-body">
              {editing ? (
                <textarea
                  className="fa-editor"
                  rows={12}
                  value={text}
                  disabled={reviewing}
                  onChange={(event) => {
                    setText(
                      event.target.value
                    );

                    setCopied(false);
                  }}
                />
              ) : (
                <div className="fa-markdown">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                  >
                    {suggestion.text || ""}
                  </ReactMarkdown>
                </div>
              )}
            </div>

            <div className="fa-result-footer">
              <p className="muted">
                Review AI-generated
                suggestions before using them.
                Accepting a suggestion does not
                automatically create tasks.
              </p>

              <div className="fa-actions">
                <button
                  type="button"
                  className="fa-btn secondary"
                  onClick={copySuggestion}
                  disabled={reviewing}
                >
                  {copied ? (
                    <Check size={15} />
                  ) : (
                    <Copy size={15} />
                  )}

                  {copied
                    ? "Copied"
                    : "Copy"}
                </button>

                {editing ? (
                  <>
                    <button
                      type="button"
                      className="fa-btn primary"
                      disabled={reviewing}
                      onClick={() =>
                        review("EDITED")
                      }
                    >
                      <Save size={15} />

                      Save changes
                    </button>

                    <button
                      type="button"
                      className="fa-btn secondary"
                      disabled={reviewing}
                      onClick={cancelEdit}
                    >
                      <X size={15} />

                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="fa-btn primary"
                      disabled={
                        reviewing ||
                        status === "ACCEPTED"
                      }
                      onClick={() =>
                        review("ACCEPTED")
                      }
                    >
                      <Check size={16} />

                      {status === "ACCEPTED"
                        ? "Accepted"
                        : "Accept suggestion"}
                    </button>

                    <button
                      type="button"
                      className="fa-btn secondary"
                      disabled={reviewing}
                      onClick={() => {
                        setText(
                          suggestion.text
                        );

                        setEditing(true);
                        setError("");
                      }}
                    >
                      <Pencil size={15} />

                      Edit suggestion
                    </button>

                    <button
                      type="button"
                      className="fa-btn reject"
                      disabled={
                        reviewing ||
                        status === "REJECTED"
                      }
                      onClick={() =>
                        review("REJECTED")
                      }
                    >
                      <X size={16} />

                      {status === "REJECTED"
                        ? "Rejected"
                        : "Reject"}
                    </button>
                  </>
                )}
              </div>

              {reviewing && (
                <span className="fa-saving">
                  <LoaderCircle
                    size={14}
                    className="fa-spinner"
                  />

                  Saving...
                </span>
              )}
            </div>
          </div>
        )}
      </section>
    </Card>
  );
}

/* ==========================================
   FEEDBACK DETAILS CONTENT
========================================== */

function FeedbackSubmissionOrigin({ feedback }) {
  const submissionId = feedback.sourceSubmissionId;

  const version = Number(
    feedback.sourceSubmissionVersion
  );

  if (
    feedback.type === "clarification" ||
    !submissionId ||
    !Number.isInteger(version) ||
    version < 1
  ) {
    return null;
  }

  const source = feedback.sourceReviewSource;

  const sourceLabel =
    source === "REGISTERED_ADVISER" ||
    source === "EXTERNAL_ADVISER"
      ? getReviewSourceLabel(source)
      : "Academic submission review";

  return (
    <div className="alert">
      <strong>
        Submission version {version}
      </strong>

      <p className="muted">
        {sourceLabel}
      </p>

      <small className="muted">
        This feedback originated from a formal
        submission review.
      </small>
    </div>
  );
}

function FeedbackDetailsContent({
  feedback,
  versions,
  onSelect,
}) {
  const { componentId: scopedComponentId } =
    useSectionContext();

  const {
    data,
    actions,
    compName,
  } = useProject();

  const permissions = usePermissions();

  const [reply, setReply] =
    useState("");

  const {
    saving,
    error,
    setError,
    execute,
  } = useMutation();

  const chainIds = versions.map(
    (version) => version.id
  );

  const latest =
    versions[versions.length - 1] ||
    feedback;

  const superseded =
    feedback.status === "Superseded";

  const lifecycleContext = {
    feedback,
    feedbackAll: data.feedbackHistory || [],
    components: data.components || [],
    tasks: data.tasks || [],
    projectId: data.project?.id,
  };

  const editError =
    validateFeedbackEdit(lifecycleContext);

  const canEdit =
    !editError &&
    permissions.canRecordFeedback;

  const nextStatus =
    feedback.status === "Open"
      ? "Resolved"
      : "Open";

  const statusError = validateFeedbackStatus({
    ...lifecycleContext,
    status: nextStatus,
  });

  const replies =
    feedback.replies || [];

  const scopedFeedback = filterSectionRecords(
    data.feedback || [],
    scopedComponentId
  );

  const options = superseded
    ? [
        feedback,
        ...scopedFeedback.filter(
          (item) =>
            !sameId(item.id, feedback.id)
        ),
      ]
    : scopedFeedback;

  const originalFeedback = (
    data.feedbackHistory || []
  ).find((item) =>
    sameId(
      item.id,
      feedback.clarifiesFeedbackId
    )
  );

  const clarifications = (
    data.feedback || []
  ).filter(
    (item) =>
      item.type === "clarification" &&
      chainIds.some((id) =>
        sameId(
          id,
          item.clarifiesFeedbackId
        )
      )
  );

  const send = async (event) => {
    event.preventDefault();

    if (!canEdit) return;

    if (!reply.trim()) {
      return setError(
        "Write a reply first."
      );
    }

    const result = await execute(() =>
      actions.addReply(
        feedback.id,
        reply.trim()
      )
    );

    if (successful(result)) {
      setReply("");
    }
  };

  const toggleStatus = async () => {
    if (!canEdit) return;

    if (statusError) {
      setError(statusError);
      return;
    }

    await execute(() =>
      actions.setFeedbackStatus(
        feedback.id,
        nextStatus
      )
    );
  };

  return (
    <>
      <FormError message={error} />

      <div className="toolbar">
        <Link
          className="btn ghost"
          to={sectionRoute("/dashboard/feedback/all", scopedComponentId)}
        >
          Back to feedback
        </Link>

        {!scopedComponentId && feedback.componentId && (
          <Link
            className="btn ghost"
            to={`/dashboard/components/details?id=${encodeURIComponent(
              feedback.componentId
            )}`}
          >
            Back to section
          </Link>
        )}

        <label>
          Feedback

          <select
            value={feedback.id}
            onChange={(event) =>
              onSelect(event.target.value)
            }
          >
            {options.map((item) => (
              <option
                key={item.id}
                value={item.id}
              >
                {(item.text || "").slice(
                  0,
                  60
                )}
              </option>
            ))}
          </select>
        </label>
      </div>

      <Card
        title={compName(
          feedback.componentId
        )}
        action={
          canEdit && (
            <button
              className="btn small"
              disabled={saving || Boolean(statusError)}
              title={statusError || undefined}
              onClick={toggleStatus}
            >
              {saving
                ? "Saving..."
                : feedback.status === "Open"
                  ? "Mark as resolved"
                  : "Reopen"}
            </button>
          )
        }
      >
        {canEdit && statusError && (
          <p className="muted" role="status">
            {statusError}
          </p>
        )}

        <div className="fb-top">
          <StatusBadge
            status={
              feedback.type ===
              "clarification"
                ? "Clarification"
                : "Feedback"
            }
          />

          <StatusBadge
            status={feedback.status}
          />

          {versions.length > 1 && (
            <span className="chip">
              Version {feedback.version || 1}
              {" of "}
              {versions.length}
            </span>
          )}
        </div>

        <FeedbackSubmissionOrigin
          feedback={feedback}
        />

        {superseded && (
          <div className="alert">
            This is a historical feedback version.
            Its original instructions are preserved.
            Authorized members may still update existing
            tasks and record revision history.

            {" "}

            <button
              className="btn ghost small"
              onClick={() =>
                onSelect(latest.id)
              }
            >
              View the latest version
            </button>
          </div>
        )}

        <p className="fb-text">
          {feedback.text}
        </p>

        <small className="muted">
          {feedback.author}
          {" · "}
          {formatDate(feedback.date)}
        </small>

        <div className="btn-row">

          {originalFeedback && (
            <Link
              className="btn ghost small"
              to={sectionRoute(`/dashboard/feedback/details?id=${originalFeedback.id}`, feedback.componentId)}
            >
              View original feedback
            </Link>
          )}
        </div>

        {canEdit && (
          <div className="btn-row">
            <ReviseFeedback
              key={feedback.id}
              feedback={feedback}
              onRevised={onSelect}
            />

            {feedback.type === "feedback" && (
              <FlagUnclear
                key={`clarify-${feedback.id}`}
                feedback={feedback}
              />
            )}
          </div>
        )}

        <h4>Replies &amp; clarifications</h4>

        {replies.length === 0 && (
          <Empty text="No replies yet." />
        )}

        {replies.map((item) => (
          <div
            key={item.id}
            className="reply"
          >
            <b>{item.author}</b>

            {" "}

            <small className="muted">
              {formatDate(item.date)}
            </small>

            <p>{item.text}</p>
          </div>
        ))}

        {canEdit && (
          <form
            className="form inline"
            onSubmit={send}
          >
            <input
              value={reply}
              disabled={saving}
              required
              onChange={(event) =>
                setReply(
                  event.target.value
                )
              }
              placeholder="Write a reply…"
            />

            <button
              className="btn"
              type="submit"
              disabled={saving}
            >
              {saving
                ? "Saving..."
                : "Reply"}
            </button>
          </form>
        )}
      </Card>

      {clarifications.length > 0 && (
        <Card title="Linked clarification requests">
          {clarifications.map((item) => (
            <Link
              key={item.id}
              className="list-row"
              to={sectionRoute(`/dashboard/feedback/details?id=${item.id}`, feedback.componentId)}
            >
              <span>{item.text}</span>

              <StatusBadge
                status={item.status}
              />
            </Link>
          ))}
        </Card>
      )}

      <NextActions
        feedback={feedback}
        chainIds={chainIds}
        readOnly={superseded}
      />

      {versions.length > 1 && (
        <Card title="Version history">
          {[...versions]
            .reverse()
            .map((version) => (
              <div
                key={version.id}
                className="reply"
                style={
                  sameId(
                    version.id,
                    feedback.id
                  )
                    ? { fontWeight: 600 }
                    : undefined
                }
              >
                <b>
                  Version{" "}
                  {version.version || 1}
                </b>

                {" "}

                <StatusBadge
                  status={version.status}
                />

                {" "}

                <small className="muted">
                  {version.author}
                  {" · "}
                  {formatDate(version.date)}
                </small>

                <p>{version.text}</p>

                {!sameId(
                  version.id,
                  feedback.id
                ) && (
                  <button
                    className="btn ghost small"
                    onClick={() =>
                      onSelect(version.id)
                    }
                  >
                    Open this version
                  </button>
                )}
              </div>
            ))}
        </Card>
      )}



      <ChangesMade
        feedback={feedback}
        chainIds={chainIds}
        readOnly={superseded}
      />
    </>
  );
}

/* ==========================================
   FEEDBACK DETAILS ROUTE
========================================== */

function FeedbackDetails() {
  const { data } = useProject();

  const [params, setParams] =
    useSearchParams();

  const {
    componentId,
    invalid,
  } = useSectionContext();

  const requestedId =
    params.get("id");

  const active =
    data.feedback || [];

  const history =
    data.feedbackHistory || [];

  const availableFeedback = filterSectionRecords(
    [...history, ...active],
    componentId
  );

  const feedback = invalid
    ? null
    : requestedId
      ? availableFeedback.find(
          (item) => sameId(item.id, requestedId)
        )
      : filterSectionRecords(
          active,
          componentId
        )[0];

  if (!feedback) {
    return (
      <Card>
        <Empty
          text={
            requestedId
              ? "This feedback is unavailable."
              : "No feedback recorded yet."
          }
        />

        <Link
          className="btn ghost"
          to={sectionRoute("/dashboard/feedback/all", componentId)}
        >
          Back to feedback
        </Link>
      </Card>
    );
  }

  return (
    <FeedbackDetailsContent
      key={`${data.project?.id}-${feedback.id}`}
      feedback={feedback}
      versions={versionsOf(
        feedback,
        history
      )}
      onSelect={(id) => {
        const nextParams =
          new URLSearchParams(params);

        nextParams.set("id", String(id));

        setParams(nextParams);
      }}
    />
  );
}

/* ==========================================
   MAIN FEEDBACK PAGE
========================================== */

export default function Feedback({
  view,
}) {
  const {
    data,
    error,
  } = useProject();

  const permissions = usePermissions();

  const { componentId } = useSectionContext();

  const feedback = filterSectionRecords(
    data.feedback || [],
    componentId
  );

  const history =
    data.feedbackHistory || [];

  const tasks =
    data.tasks || [];

  const members =
    data.members || [];

  const [f, setF] = useState({
    ...EMPTY_FILTER,
  });

  const query = String(f.q || "")
    .trim()
    .toLowerCase();

  const apply = (list) =>
    list.filter((item) => {
      const linked = linkedTasksOf(
        item,
        history,
        tasks
      );

      return (
        (
          !query ||
          `${item.text || ""} ${item.author || ""}`
            .toLowerCase()
            .includes(query)
        ) &&
        (
          !f.status ||
          item.status === f.status
        ) &&
        (
          !f.member ||
          linked.some((task) =>
            sameId(
              task.assignee,
              f.member
            )
          )
        ) &&
        inDates(
          item.date,
          f.from,
          f.to
        )
      );
    });

  if (view === "add") {
    return (
      <>
        <FormError message={error} />

        <AddFeedback
          key={`${data.project?.id}-${componentId}`}
        />
      </>
    );
  }

  if (view === "details") {
    return (
      <>
        <FormError message={error} />

        <FeedbackDetails />
      </>
    );
  }

  let items = feedback;

  if (view === "unresolved") {
    items = feedback.filter(
      (item) => item.status === "Open"
    );
  }

  if (view === "clarifications") {
    return (
      <>
        <FormError message={error} />
        <ClarificationTracker />
      </>
    );
  }

  const shown = apply(items);

  const unresolved = feedback.filter(
    (item) => item.status === "Open"
  ).length;

  const resolved = feedback.filter(
    (item) => item.status === "Resolved"
  ).length;

  const withoutActions = feedback.filter(
    (item) =>
      item.type === "feedback" &&
      item.status === "Open" &&
      linkedTasksOf(
        item,
        history,
        tasks
      ).length === 0
  ).length;

  return (
    <>
      <FormError message={error} />

      {view !== "clarifications" && (
        <div className="grid-3">
          <Card title="Open feedback & clarifications">
            <div className="big-number">
              {unresolved}
            </div>
          </Card>

          <Card title="Resolved feedback & clarifications">
            <div className="big-number">
              {resolved}
            </div>
          </Card>

          <Card title="Feedback without tasks">
            <div className="big-number">
              {withoutActions}
            </div>
          </Card>
        </div>
      )}

      {permissions.canRecordFeedback && (
        <div className="toolbar">
          <Link
            className="btn"
            to={sectionRoute("/dashboard/feedback/add", componentId)}
          >
            + Record feedback
          </Link>
        </div>
      )}

      <details
        key={`${data.project?.id}-${componentId}`}
        className="card"
      >
        <summary
          style={{
            cursor: "pointer",
            fontWeight: 700,
            padding: "4px 0",
          }}
        >
          AI Feedback Assistant
        </summary>

        <div style={{ marginTop: 16 }}>
          <Assistant
            key={`${data.project?.id}-${componentId}`}
            componentId={componentId}
          />
        </div>
      </details>

      <FilterBar
        value={f}
        onChange={setF}
        statuses={[
          "Open",
          "Resolved",
        ]}
        members={members}
        dateLabel="Received"
      />

      <FeedbackList items={shown} />
    </>
  );
}
