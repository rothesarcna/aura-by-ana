
import { useRef, useState } from "react";
import { useProject } from "../../context/ProjectContext";
import { STATUSES } from "../../data/mockData";
import { getProjectPermissions } from "../../utils/projectPermissions";
import { Card } from "../ui";

const COMPONENT_TYPES = [
  "Chapter",
  "Proposal",
  "Documentation",
  "Prototype",
  "Presentation",
  "Other",
];

const sameId = (a, b) =>
  String(a ?? "") === String(b ?? "");

export default function ComponentForm({
  initial,
  members = [],
  onSave,
  onCancel,
}) {
  const context = useProject();

  const {
    clearError,
    error: serverError,
  } = context;

  const permissions =
    context.permissions ||
    getProjectPermissions(
      context.user,
      context.selectedProject ||
        context.data?.project,
      members
    );

  const isOwner = permissions.isOwner;
  const currentMember = permissions.currentMember;

  const registeredMembers = members.filter(
    (member) =>
      member.active !== false &&
      member.registered &&
      member.userId
  );

  const [form, setForm] = useState({
    name: initial?.name ?? "",
    description: initial?.description ?? "",
    status: initial?.status ?? "Pending",
    due: initial?.due ?? "",
    owner: initial
      ? initial.owner ?? ""
      : isOwner
        ? ""
        : currentMember?.id || "",
    progress: initial?.progress ?? 0,
    type: initial?.type ?? "Chapter",
  });

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const savingRef = useRef(false);

  /* ========================================
     FORM FIELD MANAGEMENT
  ======================================== */

  const set = (key) => (event) => {
    const value = event.target.value;

    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));

    setError("");
    clearError?.();
  };

  /* ========================================
     REGISTERED MEMBER VALIDATION
  ======================================== */

  const existingOwner = members.find(
    (member) =>
      sameId(member.id, form.owner)
  );

  const hasRegisteredOwner =
    registeredMembers.some(
      (member) =>
        sameId(member.id, form.owner)
    );

  const ownerChanged =
    !initial ||
    !sameId(form.owner, initial.owner);

  /* ========================================
     FORM SUBMISSION
  ======================================== */

  const submit = async (event) => {
    event.preventDefault();

    if (savingRef.current) return;

    setError("");
    clearError?.();

    if (
      initial
        ? !permissions.canEditComponent
        : !permissions.canCreateComponent
    ) {
      setError(
        "You do not have permission to save this component."
      );

      return;
    }

    const name = form.name.trim();
    const description = form.description.trim();

    if (!name) {
      setError("Component name is required.");
      return;
    }

    if (name.length > 200) {
      setError(
        "Component name cannot exceed 200 characters."
      );

      return;
    }

    if (description.length > 5000) {
      setError(
        "Description cannot exceed 5000 characters."
      );

      return;
    }

    if (!form.due) {
      setError("Due date is required.");
      return;
    }

    const progress = Number(form.progress);

    if (
      !Number.isFinite(progress) ||
      progress < 0 ||
      progress > 100
    ) {
      setError(
        "Progress must be between 0 and 100."
      );

      return;
    }

    if (!COMPONENT_TYPES.includes(form.type)) {
      setError("Choose a valid component type.");
      return;
    }

    if (!STATUSES.includes(form.status)) {
      setError("Choose a valid component status.");
      return;
    }

    if (
      ownerChanged &&
      form.owner &&
      !hasRegisteredOwner
    ) {
      setError(
        "Choose a registered team member."
      );

      return;
    }

    if (
      initial &&
      !isOwner &&
      ownerChanged
    ) {
      setError(
        "Only the project owner can change section ownership."
      );

      return;
    }

    if (
      !initial &&
      !isOwner &&
      (
        !currentMember?.id ||
        !sameId(form.owner, currentMember.id)
      )
    ) {
      setError(
        "New sections must be assigned to your own membership."
      );

      return;
    }

    savingRef.current = true;
    setSaving(true);

    try {
      const result = await onSave({
        ...form,
        name,
        description,
        progress,
      });

      /*
       * A null or false result indicates
       * that the provider rejected the request.
       *
       * The provider already exposes the
       * corresponding server error through
       * the global workspace error handler.
       *
       * Do not create another fallback error.
       * Otherwise, dismissing the server error
       * would reveal the hidden local error.
       *
       * Preserve all unsaved form values.
       */

      if (
        result === null ||
        result === false
      ) {
        return;
      }
    } catch (err) {
      /*
       * Unexpected exceptions that escape
       * the provider are handled locally.
       */

      setError(
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        "Something went wrong while saving the component."
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  /* ========================================
     ERROR DISPLAY
  ======================================== */

  const visibleError = serverError
    ? ""
    : error;

  /* ========================================
     COMPONENT FORM
  ======================================== */

  return (
    <Card
      title={
        initial
          ? "Edit component"
          : "Add component"
      }
    >
      <form
        className="form row"
        onSubmit={submit}
        noValidate
      >
        {visibleError && (
          <div
            className="alert error full"
            role="alert"
          >
            {visibleError}
          </div>
        )}

        {/* COMPONENT NAME */}

        <label className="full">
          Name *

          <input
            value={form.name}
            onChange={set("name")}
            placeholder="e.g. Chapter 4: Results and Discussion"
            maxLength={200}
            disabled={saving}
            required
            aria-invalid={
              error === "Component name is required."
            }
          />
        </label>

        {/* DESCRIPTION */}

        <label className="full">
          Description

          <textarea
            rows={3}
            value={form.description}
            onChange={set("description")}
            maxLength={5000}
            disabled={saving}
          />
        </label>

        {/* STATUS */}

        <label>
          Status

          <select
            value={form.status}
            onChange={set("status")}
            disabled={saving}
          >
            {STATUSES.map((status) => (
              <option
                key={status}
                value={status}
              >
                {status}
              </option>
            ))}
          </select>
        </label>

        {/* COMPONENT TYPE */}

        <label>
          Type

          <select
            value={form.type}
            onChange={set("type")}
            disabled={saving}
          >
            {COMPONENT_TYPES.map((type) => (
              <option
                key={type}
                value={type}
              >
                {type}
              </option>
            ))}
          </select>
        </label>

        {/* DEADLINE */}

        <label>
          Due date *

          <input
            type="date"
            value={form.due}
            onChange={set("due")}
            disabled={saving}
            required
            aria-invalid={
              error === "Due date is required."
            }
          />
        </label>

        {/* REGISTERED COMPONENT OWNER */}

        <label>
          Owner

          <select
            value={form.owner}
            onChange={set("owner")}
            disabled={saving || !isOwner}
          >
            <option value="">
              — Unassigned —
            </option>

            {form.owner &&
              !hasRegisteredOwner && (
                <option
                  value={form.owner}
                  disabled
                >
                  {existingOwner?.name ||
                    "Former member"}
                  {" (existing assignment)"}
                </option>
              )}

            {registeredMembers.map(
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

          {!isOwner && (
            <small className="muted">
              {initial
                ? "Only the project owner can change section ownership."
                : "This section will be assigned to you."}
            </small>
          )}
        </label>

        {/* PROGRESS

            Manual progress remains temporarily
            available until FIX-004 introduces
            automatic task-based progress.
        */}

        <label className="full">
          Progress ({form.progress}%)

          <input
            type="range"
            min="0"
            max="100"
            step="5"
            value={form.progress}
            onChange={set("progress")}
            disabled={saving}
          />
        </label>

        {/* FORM ACTIONS */}

        <div
          className="btn-row full"
          style={{
            justifyContent: "flex-end",
          }}
        >
          <button
            type="button"
            className="btn ghost"
            onClick={() => {
              setError("");
              clearError?.();
              onCancel();
            }}
            disabled={saving}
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
              : initial
                ? "Save changes"
                : "Add component"}
          </button>
        </div>
      </form>
    </Card>
  );
}
