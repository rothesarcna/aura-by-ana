
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useProject } from "../../context/ProjectContext";
import { STATUSES } from "../../data/mockData";

import {
  getProjectPermissions,
} from "../../utils/projectPermissions";

const toForm = (project) => ({
  title: project?.title || "",
  description: project?.description || "",
  subjectSection: project?.subjectSection || "",
  semester: project?.semester || "",
  professor: project?.professor || "",
  deadline: project?.deadline || "",
  status: project?.status || "Pending",
});

export default function ProjectSettings() {
  const {
    selectedProject,
    actions,
    user,
    data,
  } = useProject();

  const navigate = useNavigate();

  const [form, setForm] = useState(
    () => toForm(selectedProject)
  );

  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const projectId = selectedProject?.id;

  const permissions = getProjectPermissions(
    user,
    selectedProject,
    data?.members || []
  );

  useEffect(() => {
    setForm(toForm(selectedProject));
    setSaved(false);
    setError("");

    // Reset only when switching projects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  if (!selectedProject) return null;

  const canEdit = permissions.canManageProject;

  const set = (key) => (event) => {
    setForm((previous) => ({
      ...previous,
      [key]: event.target.value,
    }));

    setSaved(false);
    setError("");
  };

  const save = async (event) => {
    event.preventDefault();

    if (!canEdit || busy) return;

    if (!form.title.trim()) {
      return setError("Project title is required.");
    }

    if (!form.subjectSection.trim()) {
      return setError("Subject – Section is required.");
    }

    setError("");
    setSaved(false);
    setBusy(true);

    try {
      const result = await actions.updateProject(
        selectedProject.id,
        {
          title: form.title.trim(),
          status: form.status,
          description: form.description.trim(),
          semester: form.semester.trim(),
          subjectSection: form.subjectSection.trim(),
          professor: form.professor.trim(),
          deadline: form.deadline || null,
        }
      );

      if (result !== null && result !== false) {
        setSaved(true);
      }
    } catch {
      setError("Could not save project settings.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!permissions.canArchiveProject || busy) {
      return;
    }

    const confirmed = window.confirm(
      `Archive "${selectedProject.title}"? ` +
      "The project will no longer appear in active projects."
    );

    if (!confirmed) return;

    setBusy(true);
    setError("");

    try {
      const result = await actions.deleteProject(
        selectedProject.id
      );

      if (result !== null && result !== false) {
        navigate("/dashboard/overview");
      }
    } catch {
      setError("Could not archive this project.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="settings-page">
      <form
        className="card settings-card"
        onSubmit={save}
        noValidate
      >
        {!canEdit && (
          <div className="alert" role="status">
            You can view these project settings.
            Only the project owner can make changes.
          </div>
        )}

        {error && (
          <div className="alert error" role="alert">
            {error}
          </div>
        )}

        {saved && (
          <div className="alert success" role="status">
            Changes saved.
          </div>
        )}

        <label>
          Project title

          <input
            type="text"
            value={form.title}
            onChange={set("title")}
            maxLength={200}
            disabled={!canEdit || busy}
            required
          />
        </label>

        <label>
          Description

          <textarea
            rows={3}
            value={form.description}
            onChange={set("description")}
            maxLength={5000}
            disabled={!canEdit || busy}
          />
        </label>

        <div className="settings-row">
          <label>
            Status

            <select
              value={form.status}
              onChange={set("status")}
              disabled={!canEdit || busy}
            >
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </label>

          <label>
            Deadline

            <input
              type="date"
              value={form.deadline}
              onChange={set("deadline")}
              disabled={!canEdit || busy}
            />
          </label>
        </div>

        <div className="settings-row">
          <label>
            Subject – Section

            <input
              type="text"
              value={form.subjectSection}
              onChange={set("subjectSection")}
              placeholder="e.g. IT 412 - CS4A"
              maxLength={100}
              disabled={!canEdit || busy}
            />
          </label>

          <label>
            Professor

            <input
              type="text"
              value={form.professor}
              onChange={set("professor")}
              placeholder="e.g. Dr. Maria Santos"
              maxLength={150}
              disabled={!canEdit || busy}
            />
          </label>
        </div>

        <div className="settings-row">
          <label>
            Semester

            <input
              type="text"
              value={form.semester}
              onChange={set("semester")}
              placeholder="e.g. 1st Semester 2026-2027"
              maxLength={100}
              disabled={!canEdit || busy}
            />
          </label>

          <label>
            Project members

            <input
              type="text"
              value={
                (data?.members || [])
                  .map((member) => member.name)
                  .join(", ")
              }
              readOnly
            />

            <small className="muted">
              Manage registered accounts, roles and
              responsibilities in Team Members.
            </small>
          </label>
        </div>

        {canEdit && (
          <div className="settings-actions">
            <button
              type="button"
              className="btn danger-soft"
              onClick={remove}
              disabled={busy}
            >
              Delete project
            </button>

            <button
              type="submit"
              className="btn"
              disabled={busy}
            >
              {busy ? "Saving..." : "Save changes"}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
