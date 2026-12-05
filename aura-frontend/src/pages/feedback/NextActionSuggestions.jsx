
import { useRef, useState } from "react";

import {
  Sparkles,
  LoaderCircle,
  Check,
} from "lucide-react";

import { projectApi } from "../../services/projectApi";
import { errorMessage } from "../../services/apiClient";

import {
  TASK_PRIORITIES,
} from "../../utils/projectPermissions";

import {
  sameId,
} from "../../utils/feedbackLifecycle";

import {
  normalizeTaskTitle,
  validateTaskDraft,
  MAX_TASK_TITLE_LENGTH,
  MAX_TASK_DESCRIPTION_LENGTH,
} from "../../utils/taskValidation";

function formatPriority(value) {
  const priority = String(value || "").toLowerCase();

  return (
    TASK_PRIORITIES.find(
      (item) => item.toLowerCase() === priority
    ) || "Medium"
  );
}

export default function NextActionSuggestions({
  projectId,
  feedback,
  existingTasks = [],
  permissions,
  actions,
  disabled = false,
  onBusyChange = () => {},
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [generated, setGenerated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const busyRef = useRef(false);

  const busy = loading || saving;

  const selected = suggestions.filter(
    (item) => item.selected
  );

  const sectionTasks = existingTasks.filter(
    (task) =>
      task &&
      !task.archived &&
      sameId(task.projectId, projectId) &&
      sameId(
        task.componentId,
        feedback.componentId
      )
  );

  const existingTitles = new Set(
    sectionTasks.map(
      (task) => normalizeTaskTitle(task.title)
    )
  );

  const update = (id, patch) => {
    setSuggestions((previous) =>
      previous.map((item) =>
        item.id === id
          ? { ...item, ...patch }
          : item
      )
    );

    setError("");
    setMessage("");
  };

  const generate = async () => {
    if (
      busyRef.current ||
      disabled ||
      !permissions.canCreateTask
    ) {
      return;
    }

    busyRef.current = true;
    onBusyChange(true);

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const response =
        await projectApi.suggestNextActions(
          projectId,
          feedback.id
        );

      if (
        !sameId(response?.feedbackId, feedback.id) ||
        !sameId(
          response?.componentId,
          feedback.componentId
        ) ||
        !Array.isArray(response?.suggestions)
      ) {
        throw new Error(
          "The AI returned an invalid response."
        );
      }

      const seen = new Set(existingTitles);

      const items = [];

      for (const item of response.suggestions) {
        if (!item || typeof item !== "object") {
          continue;
        }

        const title = String(
          item.title ?? ""
        ).trim();

        const description = String(
          item.description ?? ""
        ).trim();

        const normalizedTitle =
          normalizeTaskTitle(title);

        if (
          !normalizedTitle ||
          seen.has(normalizedTitle)
        ) {
          continue;
        }

        const validation = validateTaskDraft({
          tasks: sectionTasks,
          projectId,
          componentId: feedback.componentId,
          title,
          description,
        });

        if (validation) {
          continue;
        }

        seen.add(normalizedTitle);

        items.push({
          id: items.length + 1,
          title,
          description,
          priority: formatPriority(item.priority),
          assignee:
            permissions.defaultAssignee || "",
          due: "",
          selected: true,
        });

        if (items.length === 5) {
          break;
        }
      }

      setSuggestions(items);
      setGenerated(true);

      if (items.length === 0) {
        setMessage(
          "No additional valid actions were suggested. " +
          "Review the existing tasks or create " +
          "an action manually if needed."
        );
      }
    } catch (err) {
      setError(
        errorMessage(err) ||
          "AI suggestions are unavailable. " +
          "You can still create actions manually."
      );
    } finally {
      setLoading(false);
      busyRef.current = false;
      onBusyChange(false);
    }
  };

  const cancel = () => {
    if (busyRef.current) return;

    setSuggestions([]);
    setGenerated(false);
    setError("");
    setMessage("");
  };

  const createSelected = async () => {
    if (
      busyRef.current ||
      disabled ||
      !permissions.canCreateTask ||
      selected.length === 0
    ) {
      return;
    }

    const pendingTasks = [...sectionTasks];

    // Validate every selected suggestion before
    // sending any task creation requests.
    for (const item of selected) {
      const title = String(
        item.title ?? ""
      ).trim();

      const description = String(
        item.description ?? ""
      ).trim();

      const validation = validateTaskDraft({
        tasks: pendingTasks,
        projectId,
        componentId: feedback.componentId,
        title,
        description,
      });

      if (validation) {
        setError(
          `${validation} Edit or deselect ` +
          "the affected suggestion before continuing."
        );

        return;
      }

      const assignee = permissions.isOwner
        ? item.assignee
        : permissions.defaultAssignee;

      if (!permissions.canAssignTaskTo(assignee)) {
        setError(
          `Invalid assignment for "${title}".`
        );

        return;
      }

      // Include earlier selected suggestions so
      // duplicate titles within the batch are rejected.
      pendingTasks.push({
        projectId,
        componentId: feedback.componentId,
        title,
        archived: false,
      });
    }

    busyRef.current = true;
    onBusyChange(true);

    setSaving(true);
    setError("");
    setMessage("");

    const created = [];

    let failed = null;
    let failureMessage = "";

    try {
      for (const item of selected) {
        failed = item;

        const result = await actions.addTask({
          title: String(item.title ?? "").trim(),

          description: String(
            item.description ?? ""
          ).trim(),

          componentId: feedback.componentId,
          feedbackId: feedback.id,

          assignee: permissions.isOwner
            ? item.assignee
            : permissions.defaultAssignee,

          due: item.due,
          priority: item.priority,
          status: "To Do",
        });

        if (
          result === null ||
          result === false ||
          result === undefined
        ) {
          failureMessage =
            "The task could not be saved. " +
            "Check the workspace error message " +
            "for more details.";

          break;
        }

        created.push(item.id);

        failed = null;
      }
    } catch (err) {
      failureMessage =
        errorMessage(err) ||
        "Unable to create the remaining actions.";
    } finally {
      // Remove successfully created suggestions
      // while retaining unsuccessful and unselected ones.
      setSuggestions((previous) =>
        previous.filter(
          (item) => !created.includes(item.id)
        )
      );

      if (created.length > 0) {
        setMessage(
          `${created.length} Next Action(s) created ` +
          "and linked to this feedback."
        );
      }

      if (failed) {
        const details = [
          `Could not create "${failed.title}".`,
          failureMessage,
          created.length > 0
            ? "Previously saved actions were retained."
            : "",
          "Review the remaining suggestions and retry.",
        ]
          .filter(Boolean)
          .join(" ");

        setError(details);
      } else if (failureMessage) {
        setError(failureMessage);
      }

      if (created.length === suggestions.length) {
        setGenerated(false);
      }

      setSaving(false);
      busyRef.current = false;
      onBusyChange(false);
    }
  };

  if (!permissions.canCreateTask) {
    return null;
  }

  return (
    <section
      className="feedback-assistant aura-action-ai"
      style={{ margin: "16px 0" }}
      aria-label="AI Next Action suggestions"
      aria-busy={busy}
    >
      <div
        className="btn-row"
        style={{
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <strong>
          <Sparkles size={17} /> AI Next Actions
        </strong>
      </div>

      <p className="muted">
        Generate suggested revision tasks from this
        feedback. Review and edit them before saving.
      </p>

      {error && (
        <div className="alert error" role="alert">
          {error}
        </div>
      )}

      {message && (
        <div className="alert" role="status">
          {message}
        </div>
      )}

      {!generated && (
        <button
          type="button"
          className="btn"
          onClick={generate}
          disabled={busy || disabled}
        >
          {loading ? (
            <>
              <LoaderCircle size={16} />
              Generating suggestions...
            </>
          ) : (
            <>
              <Sparkles size={16} />
              Suggest Next Actions
            </>
          )}
        </button>
      )}

      {generated && suggestions.length > 0 && (
        <>
          <p className="muted">
            {selected.length} of {suggestions.length}
            {" "}suggestions selected
          </p>

          {suggestions.map((item, index) => (
            <div
              key={item.id}
              className="card aura-action-suggestion"
              style={{
                margin: "12px 0",
                padding: 16,
              }}
            >
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  marginBottom: 12,
                }}
              >
                <input
                  type="checkbox"
                  checked={item.selected}
                  disabled={busy || disabled}
                  onChange={(event) =>
                    update(item.id, {
                      selected: event.target.checked,
                    })
                  }
                />

                Suggestion {index + 1}
              </label>

              <div className="form aura-action-form">
                <label className="full">
                  Task title *

                  <input
                    value={item.title}
                    maxLength={MAX_TASK_TITLE_LENGTH}
                    disabled={
                      busy ||
                      disabled ||
                      !item.selected
                    }
                    onChange={(event) =>
                      update(item.id, {
                        title: event.target.value,
                      })
                    }
                  />
                </label>

                <label className="full">
                  Description

                  <textarea
                    rows={3}
                    maxLength={
                      MAX_TASK_DESCRIPTION_LENGTH
                    }
                    value={item.description}
                    disabled={
                      busy ||
                      disabled ||
                      !item.selected
                    }
                    onChange={(event) =>
                      update(item.id, {
                        description: event.target.value,
                      })
                    }
                  />
                </label>

                <label>
                  Assign to

                  <select
                    value={
                      permissions.isOwner
                        ? item.assignee
                        : permissions.defaultAssignee
                    }
                    disabled={
                      busy ||
                      disabled ||
                      !item.selected ||
                      !permissions.isOwner
                    }
                    onChange={(event) =>
                      update(item.id, {
                        assignee: event.target.value,
                      })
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
                    value={item.priority}
                    disabled={
                      busy ||
                      disabled ||
                      !item.selected
                    }
                    onChange={(event) =>
                      update(item.id, {
                        priority: event.target.value,
                      })
                    }
                  >
                    {TASK_PRIORITIES.map((priority) => (
                      <option
                        key={priority}
                        value={priority}
                      >
                        {priority}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Due date

                  <input
                    type="date"
                    value={item.due}
                    disabled={
                      busy ||
                      disabled ||
                      !item.selected
                    }
                    onChange={(event) =>
                      update(item.id, {
                        due: event.target.value,
                      })
                    }
                  />
                </label>
              </div>
            </div>
          ))}

          <div className="btn-row">
            <button
              type="button"
              className="btn"
              disabled={
                busy ||
                disabled ||
                selected.length === 0
              }
              onClick={createSelected}
            >
              {saving ? (
                <>
                  <LoaderCircle size={16} />
                  Creating actions...
                </>
              ) : (
                <>
                  <Check size={16} />
                  Create {selected.length}{" "}
                  {selected.length === 1
                    ? "Task"
                    : "Tasks"}
                </>
              )}
            </button>

            <button
              type="button"
              className="btn ghost"
              disabled={busy || disabled}
              onClick={cancel}
            >
              Cancel
            </button>
          </div>
        </>
      )}

      {generated && suggestions.length === 0 && (
        <button
          type="button"
          className="btn ghost"
          disabled={busy || disabled}
          onClick={generate}
        >
          Try again
        </button>
      )}

      <small
        className="muted"
        style={{
          display: "block",
          marginTop: 12,
        }}
      >
        Tasks are linked to this feedback and section.
        AI suggestions are not instructor-approved
        requirements. Verify them against the original
        feedback before creating tasks.
      </small>
    </section>
  );
}
