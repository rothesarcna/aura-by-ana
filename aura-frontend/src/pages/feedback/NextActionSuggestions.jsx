import { useRef, useState } from "react";

import {
  Sparkles,
  LoaderCircle,
  Check,
} from "lucide-react";

import { projectApi } from "../../services/projectApi";

import {
  TASK_PRIORITIES,
} from "../../utils/projectPermissions";

const normalize = (value) =>
  String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

const sameId = (a, b) =>
  a != null &&
  b != null &&
  String(a) === String(b);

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

  const existingTitles = new Set(
    existingTasks
      .filter((task) => !task.archived)
      .map((task) => normalize(task.title))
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

      const items = response.suggestions
        .filter((item) => {
          const title = normalize(item.title);

          if (!title || seen.has(title)) {
            return false;
          }

          seen.add(title);

          return true;
        })
        .slice(0, 5)
        .map((item, index) => ({
          id: index + 1,
          title: String(item.title || "").trim(),
          description: String(
            item.description || ""
          ).trim(),
          priority: formatPriority(item.priority),
          assignee:
            permissions.defaultAssignee || "",
          due: "",
          selected: true,
        }));

      setSuggestions(items);
      setGenerated(true);

      if (items.length === 0) {
        setMessage(
          "No additional actions were suggested. " +
          "Review the existing tasks or create " +
          "an action manually if needed."
        );
      }
    } catch (err) {
      setError(
        err?.message ||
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

    const seen = new Set(existingTitles);

    for (const item of selected) {
      const title = normalize(item.title);

      if (!title) {
        setError(
          "Every selected action needs a title."
        );
        return;
      }

      if (item.title.trim().length > 200) {
        setError(
          "Task titles cannot exceed 200 characters."
        );
        return;
      }

      if (item.description.length > 5000) {
        setError(
          "Task descriptions cannot exceed " +
          "5000 characters."
        );
        return;
      }

      if (seen.has(title)) {
        setError(
          `Duplicate action: "${item.title}". ` +
          "Edit or deselect it before continuing."
        );
        return;
      }

      seen.add(title);

      const assignee = permissions.isOwner
        ? item.assignee
        : permissions.defaultAssignee;

      if (!permissions.canAssignTaskTo(assignee)) {
        setError(
          `Invalid assignment for "${item.title}".`
        );
        return;
      }
    }

    busyRef.current = true;
    onBusyChange(true);

    setSaving(true);
    setError("");
    setMessage("");

    const created = [];

    let failed = null;

    try {
      for (const item of selected) {
        const result = await actions.addTask({
          title: item.title.trim(),
          description: item.description.trim(),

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
          failed = item;
          break;
        }

        created.push(item.id);
      }
    } catch (err) {
      setError(
        err?.message ||
          "Unable to create the remaining actions."
      );
    } finally {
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
        setError(
          `Could not create "${failed.title}". ` +
          "Previously saved actions were retained. " +
          "Review the remaining suggestions and retry."
        );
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
                    maxLength={200}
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
                    maxLength={5000}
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