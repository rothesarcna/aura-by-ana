import { useRef, useState } from "react";

import { useProject } from "../../context/ProjectContext";

import { TASK_STATUSES } from "../../utils/projectPermissions";

export default function TaskStatusControl({
  task,
  component,
  permissions,
  disabled = false,
  readOnlyContent,
  execute,
}) {
  const { actions, clearError } = useProject();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const pending = useRef(false);

  const approved = component?.status === "Approved";

  const canUpdateStatus =
    Boolean(component) &&
    !component.archived &&
    !task.archived &&
    permissions.canUpdateTask(task) &&
    (!approved || task.status !== "Done");

  const allowedStatuses = TASK_STATUSES.filter(
    (status) =>
      !approved ||
      status === task.status ||
      status === "Done"
  );

  async function updateStatus(status) {
    if (
      pending.current ||
      disabled ||
      !canUpdateStatus ||
      !allowedStatuses.includes(status) ||
      status === task.status
    ) {
      return;
    }

    pending.current = true;
    setBusy(true);
    setError("");

    try {
      if (execute) {
        await execute(() =>
          actions.setTaskStatus(task.id, status)
        );

        return;
      }

      clearError?.();

      const result = await actions.setTaskStatus(
        task.id,
        status
      );

      if (result === null || result === false) {
        setError(
          "Unable to update the task. Please try again."
        );
      }
    } catch {
      setError(
        "Unable to update the task. Please try again."
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  if (!canUpdateStatus) {
    return readOnlyContent ?? task.status;
  }

  return (
    <div
      style={{
        display: "grid",
        gap: 6,
        minWidth: 0,
      }}
    >
      <select
        aria-label={`Status for ${task.title}`}
        value={task.status}
        disabled={disabled || busy}
        onChange={(event) =>
          updateStatus(event.target.value)
        }
      >
        {allowedStatuses.map((status) => (
          <option
            key={status}
            value={status}
          >
            {status}
          </option>
        ))}
      </select>

      {busy && (
        <small className="muted" role="status">
          Saving...
        </small>
      )}

      {error && (
        <small className="danger" role="alert">
          {error}
        </small>
      )}
    </div>
  );
}