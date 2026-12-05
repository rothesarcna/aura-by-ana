import { Link } from "react-router-dom";
import { filterSectionRecords } from "../../utils/sectionNavigation";
import { useSectionContext } from "../../components/common/SectionContextBar";
import { validateTaskCreation } from "../../utils/feedbackLifecycle";

import { useEffect, useState } from "react";
import { useProject } from "../../context/ProjectContext";

import {
  Card,
  EMPTY_FILTER,
  Empty,
  FilterBar,
  ProgressBar,
  formatDate,
  inDates,
} from "../../components/ui";

import {
  ACADEMIC_ROLES,
  TASK_PRIORITIES,
  TASK_STATUSES,
  getProjectPermissions,
} from "../../utils/projectPermissions";

import InstructorInvitations from "./InstructorInvitations";

import { projectApi } from "../../services/projectApi";

/* ==========================================
   SHARED HELPERS
========================================== */

const validEmail = (email) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
    email.trim()
  );

const succeeded = (result) =>
  result !== null && result !== false;

const CUSTOM_ROLE = "__custom__";

function useMutation() {
  const { clearError } = useProject();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const execute = async (action) => {
    if (busy) return false;

    setBusy(true);
    setError("");
    clearError?.();

    try {
      const result = await action();

      if (!succeeded(result)) {
        setError(
          "The operation could not be completed. Check the error message and try again."
        );

        return false;
      }

      return true;
    } catch {
      setError(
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

function FormError({ error }) {
  return error ? (
    <div className="alert error full" role="alert">
      {error}
    </div>
  ) : null;
}

/* ==========================================
   ACADEMIC ROLE SELECTOR
========================================== */

function RoleField({
  value,
  onChange,
  disabled = false,
}) {
  const isStandard =
    ACADEMIC_ROLES.includes(value);

  const [custom, setCustom] = useState(
    Boolean(value && !isStandard)
  );

  return (
    <>
      <label>
        Role

        <select
          value={
            custom
              ? CUSTOM_ROLE
              : value || "Member"
          }
          disabled={disabled}
          onChange={(event) => {
            const next = event.target.value;

            if (next === CUSTOM_ROLE) {
              setCustom(true);
              onChange("");
            } else {
              setCustom(false);
              onChange(next);
            }
          }}
        >
          {ACADEMIC_ROLES.map((role) => (
            <option key={role} value={role}>
              {role}
            </option>
          ))}

          <option value={CUSTOM_ROLE}>
            Custom role
          </option>
        </select>
      </label>

      {custom && (
        <label>
          Custom academic role

          <input
            value={value}
            onChange={(event) =>
              onChange(event.target.value)
            }
            maxLength={100}
            placeholder="e.g. Technical Writer"
            disabled={disabled}
            required
          />
        </label>
      )}
    </>
  );
}

/* ==========================================
   ADD REGISTERED MEMBER
========================================== */

function AddMember() {
  const { actions } = useProject();

  const [email, setEmail] = useState("");
  const [role, setRole] = useState("Member");
  const [responsibilities, setResponsibilities] =
    useState("");

  const [formVersion, setFormVersion] =
    useState(0);

  const {
    busy,
    error,
    setError,
    execute,
  } = useMutation();

  const submit = async (event) => {
    event.preventDefault();

    if (!validEmail(email)) {
      return setError(
        "Enter a valid registered AURA email address."
      );
    }

    if (!role.trim()) {
      return setError(
        "Choose or enter an academic role."
      );
    }

    const ok = await execute(() =>
      actions.addMember({
        email: email.trim(),
        role: role.trim(),
        responsibilities:
          responsibilities.trim(),
      })
    );

    if (ok) {
      setEmail("");
      setRole("Member");
      setResponsibilities("");
      setFormVersion((version) => version + 1);
    }
  };

  return (
    <Card title="Add team member">
      <p className="muted">
        Your groupmate must have an existing
        AURA account before joining this project.
      </p>

      <form className="form row" onSubmit={submit}>
        <FormError error={error} />

        <label>
          Email

          <input
            type="email"
            value={email}
            onChange={(event) =>
              setEmail(event.target.value)
            }
            placeholder="groupmate@email.com"
            maxLength={200}
            disabled={busy}
            required
          />
        </label>

        <RoleField
          key={formVersion}
          value={role}
          onChange={setRole}
          disabled={busy}
        />

        <label className="full">
          Responsibilities (optional)

          <textarea
            rows={3}
            value={responsibilities}
            onChange={(event) =>
              setResponsibilities(
                event.target.value
              )
            }
            placeholder="Enter one responsibility per line"
            maxLength={2000}
            disabled={busy}
          />
        </label>

        <div className="full">
          <small className="muted">
            The member's name and email will be
            taken from their registered account.
            Academic roles describe responsibilities
            and do not grant administrative access.
          </small>
        </div>

        <button
          className="btn"
          type="submit"
          disabled={busy}
        >
          {busy ? "Adding..." : "Add"}
        </button>
      </form>
    </Card>
  );
}

/* ==========================================
   EDIT MEMBER ROLE
========================================== */

function EditMember({ member, onClose }) {
  const { actions } = useProject();

  const [role, setRole] = useState(
    member.role || "Member"
  );

  const {
    busy,
    error,
    setError,
    execute,
  } = useMutation();

  const submit = async (event) => {
    event.preventDefault();

    if (!role.trim()) {
      return setError(
        "Enter an academic role."
      );
    }

    const ok = await execute(() =>
      actions.updateMember(member.id, {
        role: role.trim(),
      })
    );

    if (ok) onClose();
  };

  return (
    <form
      className="form"
      onSubmit={submit}
      style={{ marginTop: 16 }}
    >
      <FormError error={error} />

      <RoleField
        value={role}
        onChange={setRole}
        disabled={busy}
      />

      <div className="btn-row">
        <button
          type="button"
          className="btn ghost small"
          onClick={onClose}
          disabled={busy}
        >
          Cancel
        </button>

        <button
          type="submit"
          className="btn small"
          disabled={busy}
        >
          {busy ? "Saving..." : "Save role"}
        </button>
      </div>
    </form>
  );
}

/* ==========================================
   LINK LEGACY MEMBER ACCOUNT
========================================== */

function LinkMember({ member, onClose }) {
  const { actions } = useProject();

  const [email, setEmail] = useState(
    member.email || ""
  );

  const {
    busy,
    error,
    setError,
    execute,
  } = useMutation();

  const submit = async (event) => {
    event.preventDefault();

    if (!validEmail(email)) {
      return setError(
        "Enter a registered AURA email address."
      );
    }

    const confirmed = window.confirm(
      `Link "${member.name}" to ${email.trim()}? ` +
      "Existing task assignments and responsibilities will be preserved."
    );

    if (!confirmed) return;

    const ok = await execute(() =>
      actions.linkMember(
        member.id,
        email.trim()
      )
    );

    if (ok) onClose();
  };

  return (
    <form
      className="form"
      onSubmit={submit}
      style={{ marginTop: 16 }}
    >
      <FormError error={error} />

      <p className="muted">
        This member is not linked to an AURA
        account. Link their registered account
        to enable workspace access.
      </p>

      <label>
        Registered email

        <input
          type="email"
          value={email}
          onChange={(event) =>
            setEmail(event.target.value)
          }
          disabled={busy}
          maxLength={200}
          required
        />
      </label>

      <div className="btn-row">
        <button
          type="button"
          className="btn ghost small"
          onClick={onClose}
          disabled={busy}
        >
          Cancel
        </button>

        <button
          type="submit"
          className="btn small"
          disabled={busy}
        >
          {busy
            ? "Linking..."
            : "Link account"}
        </button>
      </div>
    </form>
  );
}

/* ==========================================
   MEMBER CARD
========================================== */

function MemberCard({
  member,
  permissions,
}) {
  const { actions } = useProject();

  const [mode, setMode] = useState("");

  const {
    busy,
    error,
    execute,
  } = useMutation();

  const canRemove =
    permissions.canRemoveMember(member);

  const hasDependencies =
    member.openTaskCount > 0 ||
    member.ownedComponentCount > 0;

  const remove = async () => {
    if (!canRemove || hasDependencies) return;

    const confirmed = window.confirm(
      `Remove "${member.name}" from this project? ` +
      "Their completed work and historical records will be preserved."
    );

    if (!confirmed) return;

    await execute(() =>
      actions.removeMember(member.id)
    );
  };

  return (
    <Card>
      <div className="member">
        <span className="avatar big">
          {(member.name || "?")
            .charAt(0)
            .toUpperCase()}
        </span>

        <div>
          <strong>{member.name}</strong>

          <div className="muted">
            {member.role || "Member"}
          </div>

          {member.email && (
            <small>{member.email}</small>
          )}

          <div
            className="muted"
            style={{ marginTop: 4 }}
          >
            {member.owner
              ? "Project Owner"
              : member.registered
                ? "Registered member"
                : "Unlinked member"}
          </div>
        </div>
      </div>

      <div style={{ marginTop: 16 }}>
        <small className="muted">
          Task completion
        </small>

        <ProgressBar
          value={member.taskCompletionRate || 0}
        />

        <small className="muted">
          {member.completedTaskCount || 0}
          {" / "}
          {member.assignedTaskCount || 0}
          {" tasks completed"}
        </small>
      </div>

      <div style={{ marginTop: 12 }}>
        <small className="muted">
          {member.openTaskCount || 0}
          {" open tasks \u00b7 "}
          {member.ownedComponentCount || 0}
          {" owned sections"}
        </small>

        {member.overdueTaskCount > 0 && (
          <div className="danger">
            <small>
              {member.overdueTaskCount}
              {" overdue task(s)"}
            </small>
          </div>
        )}
      </div>

      <FormError error={error} />

      {permissions.canManageMembers && !mode && (
        <div
          className="btn-row"
          style={{ marginTop: 16 }}
        >
          {member.accountRole !== "adviser" && <button
            type="button"
            className="btn ghost small"
            onClick={() => setMode("edit")}
            disabled={busy}
          >
            Edit role
          </button>}

          {!member.registered && (
            <button
              type="button"
              className="btn ghost small"
              onClick={() => setMode("link")}
              disabled={busy}
            >
              Link account
            </button>
          )}

          {canRemove && (
            <button
              type="button"
              className="btn ghost small danger"
              onClick={remove}
              disabled={
                busy || hasDependencies
              }
              title={
                hasDependencies
                  ? "Reassign unfinished tasks and owned sections first."
                  : "Remove member"
              }
            >
              {busy
                ? "Removing..."
                : "Remove"}
            </button>
          )}
        </div>
      )}

      {canRemove && hasDependencies && (
        <small
          className="muted"
          style={{
            display: "block",
            marginTop: 8,
          }}
        >
          Reassign unfinished tasks and owned
          sections before removing this member.
        </small>
      )}

      {!member.registered && (
        <small
          className="muted"
          style={{
            display: "block",
            marginTop: 8,
          }}
        >
          Account linking is required before
          assigning new tasks to this member.
        </small>
      )}

      {mode === "edit" &&
        permissions.canManageMembers && (
          <EditMember
            member={member}
            onClose={() => setMode("")}
          />
        )}

      {mode === "link" &&
        permissions.canManageMembers && (
          <LinkMember
            member={member}
            onClose={() => setMode("")}
          />
        )}
    </Card>
  );
}

/* ==========================================
   TASK CREATION
========================================== */

const initialTask = () => ({
  title: "",
  description: "",
  assignee: "",
  componentId: "",
  feedbackId: "",
  due: "",
  priority: "Medium",
});

function AddTask({ permissions }) {
  const { data, actions } = useProject();

  const { componentId, invalid } = useSectionContext();

  const newTaskForm = () => ({
    ...initialTask(),
    componentId,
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

  const assignee = permissions.isOwner
    ? form.assignee
    : permissions.defaultAssignee;

  const set = (key) => (event) => {
    const value = event.target.value;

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

    if (invalid) {
      return setError(
        "The selected project section is unavailable."
      );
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
      {components.length === 0 ? (
        <Empty
          text={
            componentId
              ? "Tasks cannot be added to this section in its current status."
              : "No eligible sections. Create a section that is not approved."
          }
        />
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
            Component

            <select
              value={form.componentId}
              onChange={set("componentId")}
              disabled={busy || Boolean(componentId) || invalid}
              required
            >
              <option value="">
                Select a component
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
            Related feedback (optional)

            <select
              value={form.feedbackId}
              onChange={set("feedbackId")}
              disabled={
                busy || !selectedComponent
              }
            >
              <option value="">
                General task
              </option>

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
            type="submit" disabled={busy || invalid || !selectedComponent}
          >
            {busy ? "Adding..." : "Add task"}
          </button>
        </form>
      )}
    </Card>
  );
}

/* ==========================================
   TASK TABLE ROW
========================================== */

function TaskRow({ task, permissions }) {
  const { data, actions, compName, memberName } = useProject();

  const {
    busy,
    error,
    execute,
  } = useMutation();

  const component = (data.components || []).find(
    (item) => String(item.id) === String(task.componentId)
  );

  const approved = component?.status === "Approved";

  const canUpdate =
    Boolean(component) &&
    permissions.canUpdateTask(task);

  const canUpdateStatus =
    canUpdate &&
    (!approved || task.status !== "Done");

  const canArchive =
    Boolean(component) &&
    !approved &&
    permissions.canDeleteTask;

  const allowedStatuses = TASK_STATUSES.filter(
    (status) =>
      !approved ||
      status === task.status ||
      status === "Done"
  );

  const canAssign =
    permissions.canAssignOthers;

  const eligibleMembers =
    permissions.assignableMembers;

  const hasCurrentAssignee =
    eligibleMembers.some(
      (member) => member.id === task.assignee
    );

  const update = (patch) =>
    execute(() =>
      actions.updateTask(task.id, patch)
    );

  const updateStatus = (status) => {
    if (
      !canUpdateStatus ||
      !allowedStatuses.includes(status)
    ) {
      return;
    }

    return execute(() =>
      actions.setTaskStatus(task.id, status)
    );
  };

  const remove = async () => {
    if (!canArchive) return;

    if (
      !window.confirm(
        `Delete task "${task.title}"?`
      )
    ) {
      return;
    }

    await execute(() =>
      actions.deleteTask(task.id)
    );
  };

  return (
    <>
      <tr>
        <td>
          <strong>{task.title}</strong>

          {task.description && (
            <div className="muted">
              <small>{task.description}</small>
            </div>
          )}

          {task.feedbackId && (
            <div>
              <Link
                className="muted"
                to={`/dashboard/feedback/details?id=${encodeURIComponent(task.feedbackId)}&componentId=${encodeURIComponent(task.componentId)}`}
              >
                <small>View related feedback →</small>
              </Link>
            </div>
          )}

          {task.overdue && (
            <div className="danger">
              <small>Overdue</small>
            </div>
          )}
        </td>

        <td>
          {canUpdate ? (
            <select
              aria-label={`Priority for ${task.title}`}
              value={task.priority}
              disabled={busy}
              onChange={(event) =>
                update({
                  priority: event.target.value,
                })
              }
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
          ) : (
            task.priority
          )}
        </td>

        <td>
          {canAssign ? (
            <select
              aria-label={`Assignee for ${task.title}`}
              value={task.assignee || ""}
              disabled={busy}
              onChange={(event) =>
                update({
                  assignee: event.target.value,
                })
              }
            >
              <option value="">
                - Unassigned -
              </option>

              {task.assignee &&
                !hasCurrentAssignee && (
                  <option
                    value={task.assignee}
                    disabled
                  >
                    {task.assigneeName ||
                      memberName(task.assignee)}
                    {" (legacy assignment)"}
                  </option>
                )}

              {eligibleMembers.map((member) => (
                <option
                  key={member.id}
                  value={member.id}
                >
                  {member.name}
                </option>
              ))}
            </select>
          ) : (
            task.assigneeName ||
            memberName(task.assignee)
          )}
        </td>

        <td>
          {component ? (
            <Link
              to={`/dashboard/components/details?id=${encodeURIComponent(component.id)}`}
            >
              {task.componentName ||
                compName(task.componentId)}
            </Link>
          ) : (
            task.componentName ||
            compName(task.componentId)
          )}
        </td>

        <td>
          {canUpdate ? (
            <input
              type="date"
              aria-label={`Deadline for ${task.title}`}
              value={task.due || ""}
              disabled={busy}
              onChange={(event) =>
                update({
                  due: event.target.value,
                })
              }
            />
          ) : (
            task.due
              ? formatDate(task.due)
              : "-"
          )}
        </td>

        <td>
          {canUpdateStatus ? (
            <select
              aria-label={`Status for ${task.title}`}
              value={task.status}
              disabled={busy}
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
          ) : (
            task.status
          )}
        </td>

        <td>
          {canArchive && (
            <button
              type="button"
              className="btn ghost small danger"
              aria-label="Delete task"
              title={`Delete ${task.title}`}
              disabled={busy}
              onClick={remove}
            >
              Delete
            </button>
          )}
        </td>
      </tr>

      {error && (
        <tr>
          <td colSpan={7}>
            <FormError error={error} />
          </td>
        </tr>
      )}
    </>
  );
}

/* ==========================================
   RESPONSIBILITY MANAGEMENT
========================================== */

function ResponsibilityCard({
  member,
  permissions,
}) {
  const { actions } = useProject();

  const [text, setText] = useState("");

  const [editingIndex, setEditingIndex] =
    useState(null);

  const [editingText, setEditingText] =
    useState("");

  const {
    busy,
    error,
    setError,
    execute,
  } = useMutation();

  const responsibilities =
    member.responsibilities || [];

  const canManage =
    permissions.canManageResponsibilities;

  const add = async (event) => {
    event.preventDefault();

    const value = text.trim();

    if (!value) {
      return setError(
        "Enter a responsibility."
      );
    }

    if (responsibilities.includes(value)) {
      return setError(
        "This responsibility already exists."
      );
    }

    const ok = await execute(() =>
      actions.addResponsibility(
        member.id,
        value
      )
    );

    if (ok) setText("");
  };

  const saveEdit = async (event) => {
    event.preventDefault();

    const value = editingText.trim();

    if (!value) {
      return setError(
        "A responsibility cannot be empty."
      );
    }

    const duplicate = responsibilities.some(
      (item, index) =>
        index !== editingIndex &&
        item === value
    );

    if (duplicate) {
      return setError(
        "This responsibility already exists."
      );
    }

    const ok = await execute(() =>
      actions.updateResponsibility(
        member.id,
        editingIndex,
        value
      )
    );

    if (ok) {
      setEditingIndex(null);
      setEditingText("");
    }
  };

  const remove = async (index) => {
    const confirmed = window.confirm(
      `Remove "${responsibilities[index]}"?`
    );

    if (!confirmed) return;

    const ok = await execute(() =>
      actions.removeResponsibility(
        member.id,
        index
      )
    );

    if (ok) {
      setEditingIndex(null);
      setEditingText("");
    }
  };

  return (
    <Card title={member.name}>
      <div className="muted">
        {member.role}
      </div>

      <FormError error={error} />

      {responsibilities.length === 0 ? (
        <Empty
          text="No responsibilities assigned."
        />
      ) : (
        <ul className="bullets">
          {responsibilities.map(
            (responsibility, index) => (
              <li key={`${index}-${responsibility}`}>
                {editingIndex === index &&
                canManage ? (
                  <form
                    className="form"
                    onSubmit={saveEdit}
                  >
                    <input
                      value={editingText}
                      onChange={(event) =>
                        setEditingText(
                          event.target.value
                        )
                      }
                      maxLength={2000}
                      disabled={busy}
                      required
                    />

                    <div className="btn-row">
                      <button
                        type="button"
                        className="btn ghost small"
                        disabled={busy}
                        onClick={() => {
                          setEditingIndex(null);
                          setEditingText("");
                          setError("");
                        }}
                      >
                        Cancel
                      </button>

                      <button
                        type="submit"
                        className="btn small"
                        disabled={busy}
                      >
                        Save
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <span>{responsibility}</span>

                    {canManage && (
                      <div
                        className="btn-row"
                        style={{
                          marginTop: 4,
                          marginBottom: 8,
                        }}
                      >
                        <button
                          type="button"
                          className="btn ghost small"
                          disabled={
                            busy ||
                            editingIndex !== null
                          }
                          onClick={() => {
                            setEditingIndex(index);
                            setEditingText(
                              responsibility
                            );
                            setError("");
                          }}
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          className="btn ghost small danger"
                          disabled={
                            busy ||
                            editingIndex !== null
                          }
                          onClick={() =>
                            remove(index)
                          }
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </>
                )}
              </li>
            )
          )}
        </ul>
      )}

      {canManage && editingIndex === null && (
        <form
          className="form inline"
          onSubmit={add}
        >
          <input
            value={text}
            onChange={(event) =>
              setText(event.target.value)
            }
            placeholder="Add responsibility..."
            maxLength={2000}
            disabled={busy}
            required
          />

          <button
            className="btn ghost small"
            type="submit"
            disabled={busy}
          >
            {busy ? "Saving..." : "Add"}
          </button>
        </form>
      )}
    </Card>
  );
}

/* ==========================================
   TEAM PROGRESS
========================================== */

function TeamProgress({
  members,
  tasks,
  components,
  feedback,
  projectId,
  remote,
}) {
  const [analytics, setAnalytics] =
    useState(null);

  const [analyticsError, setAnalyticsError] =
    useState("");

  useEffect(() => {
    let cancelled = false;

    setAnalytics(null);
    setAnalyticsError("");

    if (!remote || !projectId) return;

    projectApi
      .getAnalytics(projectId)
      .then((result) => {
        if (!cancelled) {
          setAnalytics(result);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAnalyticsError(
            "Additional project analytics are currently unavailable."
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    remote,
    projectId,
    tasks,
    components,
    feedback,
  ]);

  const done = tasks.filter(
    (task) => task.status === "Done"
  ).length;

  const overdue = tasks.filter(
    (task) =>
      task.overdue &&
      task.status !== "Done"
  ).length;

  const unassigned = tasks.filter(
    (task) =>
      !task.assignee &&
      task.status !== "Done"
  ).length;

  const overall = tasks.length
    ? Math.round(
        (done / tasks.length) * 100
      )
    : 0;

  return (
    <>
      <Card title="Team task completion">
        <div className="big-number">
          {overall}%
        </div>

        <ProgressBar value={overall} />

        <small className="muted">
          {done} of {tasks.length} tasks done
        </small>

        <p className="muted">
          Task completion is calculated from
          actual task statuses. This is different
          from overall project progress, which is
          based on average section progress.
        </p>
      </Card>

      <div className="grid-3">
        <Card title="Open tasks">
          <div className="big-number">
            {tasks.length - done}
          </div>
        </Card>

        <Card title="Overdue tasks">
          <div className="big-number danger">
            {overdue}
          </div>
        </Card>

        <Card title="Unassigned tasks">
          <div className="big-number">
            {unassigned}
          </div>
        </Card>
      </div>

      <Card title="By member">
        {members.length === 0 ? (
          <Empty text="No members yet." />
        ) : (
          members.map((member) => (
            <div
              key={member.id}
              style={{ marginBottom: 16 }}
            >
              <div className="bar-row">
                <span>
                  {member.name}

                  <small
                    className="muted"
                    style={{ display: "block" }}
                  >
                    {member.role}
                  </small>
                </span>

                <ProgressBar
                  value={
                    member.taskCompletionRate || 0
                  }
                />

                <b>
                  {member.completedTaskCount || 0}
                  /
                  {member.assignedTaskCount || 0}
                </b>
              </div>

              <small className="muted">
                {member.openTaskCount || 0}
                {" open \u00b7 "}
                {member.overdueTaskCount || 0}
                {" overdue \u00b7 "}
                {member.ownedComponentCount || 0}
                {" owned sections"}
              </small>

              {!member.registered && (
                <div className="muted">
                  <small>
                    Unlinked membership
                  </small>
                </div>
              )}
            </div>
          ))
        )}

        <small className="muted">
          Member completion rates are based
          on assigned tasks, not overall
          academic contribution.
        </small>
      </Card>

      {analyticsError && (
        <Card title="Project analytics">
          <p className="muted">
            {analyticsError}
          </p>
        </Card>
      )}

      {analytics && (
        <Card title="Delayed components">
          {(analytics.delayedComponents || [])
            .length === 0 ? (
            <Empty text="Nothing is late." />
          ) : (
            analytics.delayedComponents.map(
              (component) => (
                <div
                  key={component.id}
                  className="bar-row"
                >
                  <span>
                    {component.name}
                  </span>

                  <small className="muted">
                    {component.status}
                  </small>

                  <b>
                    {component.daysLate}
                    {" day(s) late"}
                  </b>
                </div>
              )
            )
          )}

          <small className="muted">
            {analytics.outstandingTasks || 0}
            {" open task(s) \u00b7 "}
            {analytics.unresolvedFeedback || 0}
            {" unresolved feedback"}

            {analytics.avgDaysToCompleteTask != null
              ? ` \u00b7 average ${analytics.avgDaysToCompleteTask} day(s) to finish a task`
              : ""}
          </small>
        </Card>
      )}
    </>
  );
}

/* ==========================================
   MAIN TEAM WORKSPACE
========================================== */

export default function Team({ view }) {
  const {
    data,
    user,
    selectedProject,
    permissions: contextPermissions,
    remote,
    error,
    actions,
  } = useProject();

  const {
    members = [],
    tasks = [],
    components = [],
    feedback = [],
  } = data;

  const permissions =
    contextPermissions ||
    getProjectPermissions(
      user,
      selectedProject || data.project,
      members
    );

  const projectId =
    selectedProject?.id ||
    data.project?.id;

  const { componentId } = useSectionContext();

  const [filters, setFilters] =
    useState({ ...EMPTY_FILTER });

  useEffect(() => {
    setFilters({ ...EMPTY_FILTER });
  }, [projectId]);

  const activeMembers = members.filter(
    (member) => member.active !== false
  );

  const requestError = (
    <FormError error={error} />
  );

  /* ========================================
     VIEW: TEAM MEMBERS
  ======================================== */

  if (view === "members") {
    const instructors = activeMembers.filter(member => member.accountRole === "adviser");
    const students = activeMembers.filter(member => member.accountRole !== "adviser");
    return (
      <>
        {requestError}

        <div className="grid-3">
          {students.length === 0 && (
            <Card>
              <Empty text="No members yet." />
            </Card>
          )}

          {students.map((member) => (
            <MemberCard
              key={`${projectId}-${member.id}`}
              member={member}
              permissions={permissions}
            />
          ))}
        </div>

        <InstructorInvitations
          key={`${projectId}-${user?.id}`}
          projectId={projectId}
          instructors={instructors}
          canInvite={Boolean(remote && projectId && permissions.isOwner && user?.role === "student")}
          onRefresh={() => actions.reload?.()}
        />

        {permissions.canManageMembers && instructors.length > 0 && (
          <div className="grid-3">
            {instructors.map(member => <MemberCard key={member.id} member={member} permissions={permissions} />)}
          </div>
        )}

        {permissions.canManageMembers ? (
          <AddMember key={projectId} />
        ) : (
          <Card>
            <small className="muted">
              Only the project owner can add,
              remove, link or edit team members.
            </small>
          </Card>
        )}
      </>
    );
  }

  /* ========================================
     VIEW: TASK ASSIGNMENTS
  ======================================== */

  if (view === "tasks") {
    const query = String(filters.q || "")
      .trim()
      .toLowerCase();

    const shownTasks = filterSectionRecords(tasks, componentId)
      .filter(
        (task) =>
          (
            !query ||
            task.title
              .toLowerCase()
              .includes(query) ||
            (task.description || "")
              .toLowerCase()
              .includes(query)
          ) &&
          (
            !filters.status ||
            task.status === filters.status
          ) &&
          (
            !filters.member ||
            task.assignee === filters.member
          ) &&
          inDates(
            task.due,
            filters.from,
            filters.to
          )
      )
      .sort((a, b) => {
        const doneA = a.status === "Done" ? 1 : 0;
        const doneB = b.status === "Done" ? 1 : 0;

        return (
          doneA - doneB ||
          (b.urgency ?? 0) - (a.urgency ?? 0) ||
          (a.due || "9999-12-31").localeCompare(
            b.due || "9999-12-31"
          )
        );
      });

    return (
      <>
        {requestError}



        <FilterBar
          value={filters}
          onChange={setFilters}
          statuses={TASK_STATUSES}
          members={activeMembers.filter(
            (member) =>
              String(member.accountRole || "")
                .toLowerCase() !== "adviser"
          )}
          dateLabel="Due"
        />

        <Card title="Next Actions">
          {permissions.isAdviser ? (
            <p className="muted">
              Monitor student revision tasks, deadlines
              and completion status. Students are
              responsible for carrying out their assigned work.
            </p>
          ) : !permissions.isOwner ? (
            <p className="muted">
              You can view all project tasks,
              but only update tasks assigned
              to your account.
            </p>
          ) : (
            <p className="muted">
              Assign revision tasks to registered students
              and monitor the team's progress.
            </p>
          )}

          {tasks.length === 0 ? (
            <Empty text="No tasks yet." />
          ) : shownTasks.length === 0 ? (
            <Empty
              text="No tasks match your filters."
            />
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Priority</th>
                    <th>Assigned to</th>
                    <th>Project Section</th>
                    <th>Due</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>

                <tbody>
                  {shownTasks.map((task) => (
                    <TaskRow
                      key={`${projectId}-${task.id}`}
                      task={task}
                      permissions={permissions}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {permissions.canCreateTask && (
          <AddTask
            key={projectId}
            permissions={permissions}
          />
        )}
      </>
    );
  }

  /* ========================================
     VIEW: RESPONSIBILITIES
  ======================================== */

  if (view === "responsibilities") {
    return (
      <>
        {requestError}

        {!permissions.canManageResponsibilities && (
          <Card>
            <small className="muted">
              Responsibilities are managed
              by the project owner.
            </small>
          </Card>
        )}

        <div className="grid-3">
          {activeMembers.length === 0 && (
            <Card>
              <Empty text="No members yet." />
            </Card>
          )}

          {activeMembers.map((member) => (
            <ResponsibilityCard
              key={`${projectId}-${member.id}`}
              member={member}
              permissions={permissions}
            />
          ))}
        </div>
      </>
    );
  }

  /* ========================================
     VIEW: TEAM PROGRESS
  ======================================== */

  return (
    <>
      {requestError}

      <TeamProgress
        key={projectId}
        members={activeMembers}
        tasks={tasks}
        components={components}
        feedback={feedback}
        projectId={projectId}
        remote={remote}
      />
    </>
  );
}
