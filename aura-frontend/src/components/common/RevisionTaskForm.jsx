import useMutation from "../../hooks/useMutation";
import FormError from "./FormError";

import { useState } from "react";
import { useProject } from "../../context/ProjectContext";
import { useSectionContext } from "./SectionContextBar";
import { validateTaskCreation } from "../../utils/feedbackLifecycle";
import { TASK_PRIORITIES } from "../../utils/projectPermissions";
import { Card, Empty } from "../ui";

const initialTask = () => ({
  title: "",
  description: "",
  assignee: "",
  componentId: "",
  feedbackId: "",
  due: "",
  priority: "Medium",
});

export default function RevisionTaskForm({
  permissions,
  fixedComponentId = "",
  fixedFeedbackId = "",
  onSuccess,
  onCancel,
}) {
  const { data, actions } = useProject();

  const sectionContext = useSectionContext();

  const componentId =
    fixedComponentId || sectionContext.componentId;

  const invalid =
    !fixedComponentId && sectionContext.invalid;

  const newTaskForm = () => ({
    ...initialTask(),
    componentId,
    feedbackId: fixedFeedbackId,
  });

  const [form, setForm] = useState(
    newTaskForm
  );

  const {
    busy,
    error,
    setError,
    execute,
  } = useMutation();

  const lifecycleContext = {
    projectId: data.project?.id,
    components: data.components || [],
    feedbackAll: data.feedbackHistory || [],
  };

  const components = lifecycleContext.components.filter(
    (component) =>
      (!componentId ||
        String(component.id) === String(componentId)) &&
      !validateTaskCreation({
        ...lifecycleContext,
        componentId: component.id,
      })
  );

  const availableFeedback = (data.feedback || []).filter(
    (item) =>
      item.type === "feedback" &&
      String(item.componentId) === String(form.componentId) &&
      !validateTaskCreation({
        ...lifecycleContext,
        componentId: form.componentId,
        feedbackId: item.id,
      })
  );

  const selectedComponent = components.find(
    (component) =>
      String(component.id) === String(form.componentId)
  );

  const fixedFeedbackUnavailable =
    Boolean(fixedFeedbackId) &&
    !availableFeedback.some(
      (item) =>
        String(item.id) === String(fixedFeedbackId)
    );

  const unavailableReason = invalid
    ? "The selected project section is unavailable."
    : components.length === 0
      ? componentId
        ? "Tasks cannot be added to this section in its current status."
        : "No eligible sections. Create a section that is not approved."
      : fixedFeedbackUnavailable
        ? "The selected feedback is no longer available for revision tasks. Close this form and select active feedback."
        : "";

  const assignee = permissions.isOwner
    ? form.assignee
    : permissions.defaultAssignee;

  const set = (key) => (event) => {
    const value = event.target.value;

    if (
      (key === "componentId" && componentId) ||
      (key === "feedbackId" && fixedFeedbackId)
    ) {
      return;
    }

    setForm((previous) => ({
      ...previous,
      [key]: value,

      ...(key === "componentId"
        ? { feedbackId: "" }
        : {}),
    }));

    setError("");
  };

  const submit = async (event) => {
    event.preventDefault();

    if (busy) {
      return;
    }

    if (!permissions.canCreateTask) {
      return setError(
        "You do not have permission to create revision tasks."
      );
    }

    if (unavailableReason) {
      return setError(unavailableReason);
    }


    if (
      componentId &&
      String(form.componentId) !== String(componentId)
    ) {
      return setError(
        "This task must belong to the selected section."
      );
    }

    if (!form.title.trim()) {
      return setError(
        "Enter a task title."
      );
    }

    if (
      fixedFeedbackId &&
      String(form.feedbackId) !== String(fixedFeedbackId)
    ) {
      return setError(
        "This task must remain linked to the selected feedback."
      );
    }

    const validation = validateTaskCreation({
      ...lifecycleContext,
      componentId: form.componentId,
      feedbackId: form.feedbackId,
    });

    if (validation) {
      return setError(validation);
    }

    if (
      !permissions.canAssignTaskTo(assignee)
    ) {
      return setError(
        "Choose an eligible registered member."
      );
    }

    if (
      form.feedbackId &&
      !availableFeedback.some(
        (item) => String(item.id) === String(form.feedbackId)
      )
    ) {
      return setError(
        "Choose an active feedback item."
      );
    }

    const ok = await execute(() =>
      actions.addTask({
        ...form,
        title: form.title.trim(),
        description: form.description.trim(),
        assignee,
      })
    );

    if (ok) {
      setForm(newTaskForm());
      onSuccess?.();
    }
  };

  if (!permissions.canCreateTask) {
    return null;
  }

  return (
    <Card
      title={
        permissions.isOwner
          ? "Assign a task"
          : "Create your task"
      }
    >
      {unavailableReason ? (
        <>
          <Empty text={unavailableReason} />

          {onCancel && (
            <button
              className="btn ghost"
              type="button"
              disabled={busy}
              onClick={onCancel}
            >
              Cancel
            </button>
          )}
        </>
      ) : (
        <form
          className="form row"
          onSubmit={submit}
        >
          <FormError error={error} />

          {!permissions.isOwner && (
            <div className="full">
              <small className="muted">
                Tasks you create are assigned
                to your own membership.
              </small>
            </div>
          )}

          <label className="full">
            Task

            <input
              value={form.title}
              onChange={set("title")}
              placeholder="e.g. Revise the methodology"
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
              placeholder="Describe what needs to be completed"
              disabled={busy}
            />
          </label>

          <label>
            {fixedComponentId ? "Project section" : "Component"}

            <select
              value={form.componentId}
              onChange={set("componentId")}
              disabled={busy || Boolean(componentId) || invalid}
              required
            >
              <option value="">
                Select a section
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
            {fixedFeedbackId
              ? "Related feedback"
              : "Related feedback (optional)"}

            <select
              value={form.feedbackId}
              onChange={set("feedbackId")}
              disabled={
                busy || !selectedComponent || Boolean(fixedFeedbackId)
              }
            >
              {!fixedFeedbackId && (
                <option value="">
                  General task
                </option>
              )}

              {availableFeedback.map(
                (item) => (
                  <option
                    key={item.id}
                    value={item.id}
                  >
                    {item.text.length > 80
                      ? `${item.text.slice(0, 80)}...`
                      : item.text}
                  </option>
                )
              )}
            </select>
          </label>

          <label>
            Assign to

            <select
              value={assignee}
              onChange={set("assignee")}
              disabled={
                busy || !permissions.isOwner
              }
            >
              {permissions.isOwner && (
                <option value="">
                  - Unassigned -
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
            Deadline

            <input
              type="date"
              value={form.due}
              onChange={set("due")}
              disabled={busy}
            />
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

          <button
            className="btn"
            type="submit"
            disabled={
              busy ||
              Boolean(unavailableReason) ||
              !selectedComponent ||
              !permissions.canCreateTask
            }
          >
            {busy ? "Adding..." : "Add task"}
          </button>

          {onCancel && (
            <button
              className="btn ghost"
              type="button"
              disabled={busy}
              onClick={onCancel}
            >
              Cancel
            </button>
          )}
        </form>
      )}
    </Card>
  );
}
