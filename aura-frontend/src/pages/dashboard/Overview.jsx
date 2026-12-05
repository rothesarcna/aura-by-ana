
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useProject } from "../../context/ProjectContext";
import Icon from "../../components/Icons";
import InstructorInbox from "./InstructorInbox";
import StudentWorkspace from "./StudentWorkspace";
import InstructorWorkspace from "./InstructorWorkspace";
import { STATUSES } from "../../data/mockData";

import {
  CommitRow,
  Empty,
  ProgressBar,
  StatusBadge,
  daysUntil,
  formatDate,
} from "../../components/ui";

import {
  getProjectPermissions,
} from "../../utils/projectPermissions";

const EMPTY_FORM = {
  title: "",
  description: "",
  subjectSection: "",
  semester: "",
  professor: "",
  deadline: "",
  members: "",
  status: "Pending",
};

export default function Overview() {
  const {
    data = {},
    user,
    selectedProject,
    setSelectedProject,
    projects: projectsList = [],
    projectProgress,
    actions,
    error,
    clearError,
  } = useProject();

  /* ==========================================
     SEARCH AND FILTERS
  ========================================== */

  const isInstructor = user?.role === "adviser";

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] =
    useState("All");
  const [typeFilter, setTypeFilter] =
    useState("All");

  const [openMenuId, setOpenMenuId] =
    useState(null);

  /* ==========================================
     PROJECT FORM STATE
  ========================================== */

  const [showModal, setShowModal] =
    useState(false);

  const [editingProject, setEditingProject] =
    useState(null);

  const [form, setForm] = useState({
    ...EMPTY_FORM,
  });

  const [formError, setFormError] =
    useState("");

  const [saving, setSaving] = useState(false);

  const [deletingId, setDeletingId] =
    useState(null);

  const setField = (key) => (event) => {
    setForm((previous) => ({
      ...previous,
      [key]: event.target.value,
    }));

    setFormError("");
    clearError?.();
  };

  /* ==========================================
     PROJECT PERMISSIONS
  ========================================== */

  const isProjectOwner = (project) =>
    Boolean(
      user?.id != null &&
      project?.ownerId != null &&
      String(project.ownerId) === String(user.id)
    );

  const permissions = getProjectPermissions(
    user,
    selectedProject,
    data.members || []
  );

  /* ==========================================
     DROPDOWN MANAGEMENT
  ========================================== */

  useEffect(() => {
    const handleOutsideClick = () =>
      setOpenMenuId(null);

    window.addEventListener(
      "click",
      handleOutsideClick
    );

    return () =>
      window.removeEventListener(
        "click",
        handleOutsideClick
      );
  }, []);

  const toggleMenu = (event, projectId) => {
    event.stopPropagation();

    setOpenMenuId((current) =>
      current === projectId ? null : projectId
    );
  };

  /* ==========================================
     OPEN CREATE PROJECT FORM
  ========================================== */

  const handleOpenAddModal = () => {
    if (saving || isInstructor) return;

    clearError?.();
    setFormError("");
    setEditingProject(null);
    setForm({ ...EMPTY_FORM });
    setOpenMenuId(null);
    setShowModal(true);
  };

  /* ==========================================
     OPEN EDIT PROJECT FORM
  ========================================== */

  const handleOpenEditModal = (
    event,
    project
  ) => {
    event.stopPropagation();

    if (!isProjectOwner(project) || saving) {
      return;
    }

    clearError?.();
    setFormError("");
    setOpenMenuId(null);
    setEditingProject(project);

    setForm({
      title: project.title || "",
      description: project.description || "",
      subjectSection:
        project.subjectSection || "",
      semester: project.semester || "",
      professor: project.professor || "",
      deadline: project.deadline || "",
      status: project.status || "Pending",

      // Membership is managed separately.
      members: "",
    });

    setShowModal(true);
  };

  const closeModal = () => {
    if (saving) return;

    setShowModal(false);
    setEditingProject(null);
    setFormError("");
    clearError?.();
  };

  /* ==========================================
     ARCHIVE PROJECT
  ========================================== */

  const handleDeleteProject = async (
    event,
    project
  ) => {
    event.stopPropagation();

    setOpenMenuId(null);

    if (
      !isProjectOwner(project) ||
      deletingId !== null
    ) {
      return;
    }

    const confirmed = window.confirm(
      `Archive "${project.title}"? ` +
      "It will no longer appear in your active projects."
    );

    if (!confirmed) return;

    setDeletingId(project.id);
    clearError?.();

    try {
      await actions.deleteProject(project.id);
    } catch {
      setFormError(
        "Could not archive the project. Please try again."
      );
    } finally {
      setDeletingId(null);
    }
  };

  /* ==========================================
     CREATE OR UPDATE PROJECT
  ========================================== */

  const handleSaveProject = async (event) => {
    event.preventDefault();

    if (saving) return;

    setFormError("");
    clearError?.();

    const title = form.title.trim();
    const subjectSection =
      form.subjectSection.trim();

    if (!title) {
      setFormError("Project title is required.");
      return;
    }

    if (!subjectSection) {
      setFormError(
        "Subject and section are required."
      );
      return;
    }

    if (
      editingProject &&
      !isProjectOwner(editingProject)
    ) {
      setFormError(
        "Only the project owner can edit this project."
      );
      return;
    }

    const fields = {
      title,
      status: form.status,
      description: form.description.trim(),
      semester: form.semester.trim(),
      subjectSection,
      professor: form.professor.trim(),
      deadline: form.deadline || null,
    };

    // Initial members are registered email
    // addresses, never manually entered names.
    if (!editingProject) {
      const ownerEmail = String(
        user?.email || ""
      )
        .trim()
        .toLowerCase();

      const emails = [
        ...new Set(
          form.members
            .split(/[,;\n]+/)
            .map((email) =>
              email.trim().toLowerCase()
            )
            .filter(Boolean)
        ),
      ];

      const invalidEmail = emails.find(
        (email) =>
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
            email
          ) || email.length > 200
      );

      if (invalidEmail) {
        setFormError(
          `"${invalidEmail}" is not a valid email address.`
        );
        return;
      }

      // The backend creates the owner
      // membership automatically.
      fields.members = emails.filter(
        (email) => email !== ownerEmail
      );
    }

    setSaving(true);

    try {
      const result = editingProject
        ? await actions.updateProject(
            editingProject.id,
            fields
          )
        : await actions.addProject(fields);

      if (result === null || result === false) {
        setFormError(
          "The project could not be saved. Check the error message and try again."
        );

        return;
      }

      // Close only after a successful save.
      setShowModal(false);
      setEditingProject(null);
      setForm({ ...EMPTY_FORM });
      setFormError("");
    } catch {
      setFormError(
        "Unable to save the project. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  /* ==========================================
     PROJECT FILTERING
  ========================================== */

  const filteredProjects = projectsList.filter(
    (project) => {
      const query = search.trim().toLowerCase();

      const matchesSearch =
        (project.title || "")
          .toLowerCase()
          .includes(query) ||
        (project.description || "")
          .toLowerCase()
          .includes(query) ||
        (project.subjectSection || "")
          .toLowerCase()
          .includes(query);

      const matchesStatus =
        statusFilter === "All" ||
        project.status === statusFilter;

      const matchesType =
        typeFilter === "All" ||
        project.type === typeFilter;

      return (
        matchesSearch &&
        matchesStatus &&
        matchesType
      );
    }
  );

  const projectTypes = [
    ...new Set(
      projectsList
        .map((project) => project.type)
        .filter(Boolean)
    ),
  ];

  const hasFilters =
    search !== "" ||
    statusFilter !== "All" ||
    typeFilter !== "All";

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("All");
    setTypeFilter("All");
  };

  /* ==========================================
     VIEW 1: MY PROJECTS
  ========================================== */

  if (!selectedProject) {
    const fullName = (user?.fullName || "").trim();

    const displayName = isInstructor
      ? fullName
      : fullName.split(/\s+/)[0];

    return (
      <div className="projects-dashboard-page">

        {/* Welcome banner */}

        <div className="hero">
          <div className="hero-text">
            <div className="eyebrow">
              <Icon name="sparkle" size={16} />
              Academic Dashboard
            </div>

            <h1>
              Welcome back
              {displayName ? `, ${displayName}!` : "!"}
              {" "}
              <span aria-hidden="true">
                👋
              </span>
            </h1>

            <p>
              {isInstructor
                ? "Review student submissions, provide feedback, and monitor supervised projects."
                : "Manage your project sections, respond to feedback, and complete revision tasks."}
            </p>
          </div>

          {!isInstructor && (
            <button
              type="button"
              className="btn btn-with-icon"
              onClick={handleOpenAddModal}
            >
              <Icon name="plus" size={18} />
              <span>Create New Project</span>
            </button>
          )}
        </div>

        {/* Request errors */}

        {!showModal && (error || formError) && (
          <div
            className="alert error"
            role="alert"
          >
            {error || formError}
          </div>
        )}

        {isInstructor && (
          <InstructorInbox
            onRefreshProjects={() => actions.reload()}
          />
        )}

        {/* Section title and filters */}

        <div className="section-head">
          <div>
            <div className="section-title">
              <h2>{isInstructor ? "My Supervised Projects" : "My Projects"}</h2>

              <span className="pill">
                {projectsList.length} {projectsList.length === 1 ? "Project" : "Projects"}
              </span>
            </div>

            <p className="muted">
              {isInstructor
                ? "Monitor the academic projects you supervise."
                : "Manage your thesis, capstone, and research projects."}
            </p>
          </div>

          <div className="toolbar-inline">
            <div className="search-field">
              <Icon name="search" size={18} />

              <input
                type="text"
                placeholder="Search projects..."
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                aria-label="Search projects"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(
                  event.target.value
                )
              }
              aria-label="Filter by status"
            >
              <option value="All">
                All Statuses
              </option>

              {STATUSES.map((status) => (
                <option
                  key={status}
                  value={status}
                >
                  {status}
                </option>
              ))}
            </select>

            {projectTypes.length > 0 && (
              <select
                value={typeFilter}
                onChange={(event) =>
                  setTypeFilter(
                    event.target.value
                  )
                }
                aria-label="Filter by type"
              >
                <option value="All">
                  All Types
                </option>

                {projectTypes.map((type) => (
                  <option
                    key={type}
                    value={type}
                  >
                    {type}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Create and edit project modal */}

        {showModal && (
          <div
            className="modal-backdrop"
            onClick={closeModal}
          >
            <div
              className="card modal-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="project-modal-title"
              onClick={(event) =>
                event.stopPropagation()
              }
            >
              <div className="card-head">
                <h3 id="project-modal-title">
                  {editingProject
                    ? "Edit Project"
                    : "Add New Project"}
                </h3>

                <button
                  type="button"
                  className="btn ghost small danger"
                  onClick={closeModal}
                  disabled={saving}
                  aria-label="Close project form"
                >
                  ✕
                </button>
              </div>

              {(error || formError) && (
                <div
                  className="alert error"
                  role="alert"
                >
                  {error || formError}
                </div>
              )}

              <form
                className="form row"
                onSubmit={handleSaveProject}
              >
                <label className="full">
                  Project Title *

                  <input
                    type="text"
                    required
                    maxLength={200}
                    placeholder="e.g. Campus Shuttle Tracker"
                    value={form.title}
                    onChange={setField("title")}
                    disabled={saving}
                  />
                </label>

                <label>
                  Subject – Section *

                  <input
                    type="text"
                    required
                    maxLength={100}
                    placeholder="e.g. IT 412 - CS4A"
                    value={form.subjectSection}
                    onChange={setField(
                      "subjectSection"
                    )}
                    disabled={saving}
                  />
                </label>

                <label>
                  Semester (optional)

                  <input
                    type="text"
                    maxLength={100}
                    placeholder="e.g. 1st Semester 2026-2027"
                    value={form.semester}
                    onChange={setField("semester")}
                    disabled={saving}
                  />
                </label>

                <label>
                  Professor (optional)

                  <input
                    type="text"
                    maxLength={150}
                    placeholder="e.g. Dr. Maria Santos"
                    value={form.professor}
                    onChange={setField("professor")}
                    disabled={saving}
                  />
                </label>

                <label>
                  Deadline

                  <input
                    type="date"
                    value={form.deadline}
                    onChange={setField("deadline")}
                    disabled={saving}
                  />
                </label>

                <label>
                  Status

                  <select
                    value={form.status}
                    onChange={setField("status")}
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

                {/* Initial registered members */}

                {!editingProject ? (
                  <label className="full">
                    Member Emails (optional)

                    <textarea
                      rows={2}
                      placeholder="member1@email.com, member2@email.com"
                      value={form.members}
                      onChange={setField("members")}
                      disabled={saving}
                    />

                    <small className="muted">
                      Enter the registered AURA
                      email addresses of your
                      groupmates, separated by
                      commas or new lines.
                      You are automatically added
                      as the project owner.
                    </small>

                    <small className="muted">
                      You can also add members later
                      through Team Members.
                    </small>
                  </label>
                ) : (
                  <div className="full">
                    <strong>
                      Project Members
                    </strong>

                    <p className="muted">
                      {(
                        editingProject.members || []
                      ).join(", ") ||
                        "No members to display."}
                    </p>

                    <small className="muted">
                      Manage member accounts, roles,
                      and responsibilities in the
                      Team Members workspace.
                    </small>
                  </div>
                )}

                <label className="full">
                  Description

                  <textarea
                    rows={3}
                    maxLength={5000}
                    placeholder="Short summary or overview of the project..."
                    value={form.description}
                    onChange={setField(
                      "description"
                    )}
                    disabled={saving}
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
                    onClick={closeModal}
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
                      : editingProject
                        ? "Update Project"
                        : "Create Project"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Empty project collection */}

        {filteredProjects.length === 0 ? (
          <div className="card empty-state">
            <Empty
              text={
                projectsList.length === 0
                  ? isInstructor
                    ? "You have no supervised projects yet. Accept a project invitation to get started."
                    : "You don't have any projects yet. Create one to start tracking feedback and revisions."
                  : "No projects match your search or filters."
              }
            />

            <div
              className="btn-row"
              style={{
                justifyContent: "center",
              }}
            >
              {hasFilters && (
                <button
                  type="button"
                  className="btn ghost"
                  onClick={clearFilters}
                >
                  Clear filters
                </button>
              )}

              {!isInstructor && projectsList.length === 0 && (
                <button
                  type="button"
                  className="btn btn-with-icon"
                  onClick={handleOpenAddModal}
                >
                  <Icon name="plus" size={18} />

                  <span>
                    Create your first project
                  </span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="project-grid">
            {filteredProjects.map((project) => {
              const progress =
                projectProgress(project);

              const hasMembershipData =
                Array.isArray(project.memberships);

              const memberships =
                (project.memberships || []).filter(
                  (member) => member.active !== false
                );

              const memberCount = hasMembershipData
                ? memberships.length
                : (project.members || []).length;

              const registeredCount =
                memberships.filter(
                  (member) =>
                    member.registered &&
                    member.active !== false
                ).length;

              const owner =
                isProjectOwner(project);

              const currentMembership =
                memberships.find(
                  (member) =>
                    member.userId &&
                    String(member.userId) ===
                      String(user?.id)
                );

              const deleting =
                deletingId === project.id;

              return (
                <div
                  key={project.id}
                  className="card project-card"
                  onClick={() => {
                    if (!deleting) {
                      setSelectedProject(project);
                    }
                  }}
                >
                  <div>
                    <div className="pc-top">
                      <span className="chip-soft">
                        {project.type ||
                          project.subjectSection ||
                          "Project"}
                      </span>

                      <StatusBadge
                        status={project.status}
                      />
                    </div>

                    <h3
                      className="pc-title"
                      title={project.title}
                    >
                      {project.title}
                    </h3>

                    <p className="muted pc-desc">
                      {project.description ||
                        "No description yet."}
                    </p>

                    {(project.subjectSection ||
                      project.professor) && (
                      <p className="pc-meta muted">
                        {[
                          project.type
                            ? project.subjectSection
                            : null,
                          project.professor,
                        ]
                          .filter(Boolean)
                          .join(" • ")}
                      </p>
                    )}

                    <p className="pc-meta muted">
                      {owner
                        ? "Project Owner"
                        : isInstructor ||
                            currentMembership?.role?.toLowerCase() === "adviser"
                          ? "Instructor"
                          : "Project Member"}
                    </p>
                  </div>

                  <div>
                    <div className="pc-progress-label">
                      <span className="muted">
                        Overall Project Progress
                      </span>

                      <strong>
                        {progress}%
                      </strong>
                    </div>

                    <ProgressBar value={progress} />

                    <div className="pc-footer">
                      <span>
                        <Icon
                          name="calendar"
                          size={15}
                        />

                        {" "}Due:{" "}

                        {project.deadline
                          ? formatDate(
                              project.deadline
                            )
                          : "—"}
                      </span>

                      <span
                        title={
                          hasMembershipData
                            ? `${registeredCount} registered member(s) out of ${memberCount}`
                            : `${memberCount} member(s)`
                        }
                      >
                        <Icon
                          name="users"
                          size={15}
                        />

                        {" "}{memberCount}{" "}

                        {memberCount === 1
                          ? "member"
                          : "members"}
                      </span>
                    </div>

                    <div
                      className="pc-actions"
                      onClick={(event) =>
                        event.stopPropagation()
                      }
                    >
                      <button
                        type="button"
                        className="btn ghost open-btn btn-with-icon"
                        onClick={() =>
                          setSelectedProject(
                            project
                          )
                        }
                        disabled={deleting}
                      >
                        <Icon
                          name="folder"
                          size={18}
                        />

                        <span>Open Project</span>
                      </button>

                      {/* Owner-only options */}

                      {owner && (
                        <div className="menu-wrap">
                          <button
                            type="button"
                            className="icon-btn outlined"
                            onClick={(event) =>
                              toggleMenu(
                                event,
                                project.id
                              )
                            }
                            aria-label="Project Options"
                            aria-haspopup="menu"
                            aria-expanded={
                              openMenuId ===
                              project.id
                            }
                            disabled={deleting}
                          >
                            <Icon
                              name="dots"
                              size={18}
                            />
                          </button>

                          {openMenuId ===
                            project.id && (
                            <div
                              className="menu"
                              role="menu"
                              onClick={(event) =>
                                event.stopPropagation()
                              }
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={(event) =>
                                  handleOpenEditModal(
                                    event,
                                    project
                                  )
                                }
                              >
                                Edit Project
                              </button>

                              <button
                                type="button"
                                role="menuitem"
                                className="danger"
                                onClick={(event) =>
                                  handleDeleteProject(
                                    event,
                                    project
                                  )
                                }
                              >
                                {deleting
                                  ? "Archiving..."
                                  : "Archive Project"}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (permissions.isStudent && permissions.canAccess) {
    return (
      <StudentWorkspace
        project={selectedProject}
        user={user}
        data={data}
        overall={projectProgress(selectedProject)}
      />
    );
  }

if (permissions.isAdviser && permissions.canAccess) {
    return (
      <InstructorWorkspace
        project={selectedProject}
        user={user}
        data={data}
        overall={projectProgress(selectedProject)}
      />
    );
  }

/* ==========================================
     VIEW 2: PROJECT DASHBOARD
  ========================================== */

  const {
    components = [],
    history = [],
    revisions = [],
    feedback = [],
    tasks = [],
  } = data;

  // Use the backend-authoritative project progress.
  const overall =
    projectProgress(selectedProject);

  const approvedCount = components.filter(
    (component) =>
      component.status === "Approved"
  ).length;

  const pendingTasks = tasks.filter(
    (task) => task.status !== "Done"
  ).length;

  const completedTasks = tasks.filter(
    (task) => task.status === "Done"
  ).length;

  const unresolvedFeedbackCount =
    feedback.filter(
      (item) => item.status === "Open"
    ).length;

  const pendingClarificationsCount =
    feedback.filter(
      (item) =>
        item.type === "clarification" &&
        item.status === "Open"
    ).length;

  /* ==========================================
     DEADLINES
  ========================================== */

  const upcoming = components
    .filter(
      (component) =>
        component.status !== "Approved" &&
        component.due
    )
    .sort((a, b) =>
      a.due.localeCompare(b.due)
    );

  /* ==========================================
     NEXT REQUIRED ACTIONS
  ========================================== */

  const unlinkedFeedback = feedback.filter(
    (item) =>
      item.type === "feedback" &&
      item.status === "Open" &&
      !tasks.some(
        (task) => task.feedbackId === item.id
      )
  );

  const pendingActions = [
    ...unlinkedFeedback.map((item) => ({
      id: `fb-new-${item.id}`,

      text: `Turn into a next action: ${
        item.text.length > 70
          ? `${item.text.slice(0, 70)}…`
          : item.text
      }`,

      to: `/dashboard/feedback/details?id=${item.id}`,
    })),

    ...revisions
      .filter(
        (revision) =>
          revision.status === "For Revision"
      )
      .map((revision) => ({
        id: `rev-fr-${revision.id}`,

        text: `Finish ${
          (revision.tasks || []).filter(
            (task) => !task.done
          ).length
        } revision task(s) for "${revision.title}"`,

        to: "/dashboard/revisions/for-revision",
      })),

    ...revisions
      .filter(
        (revision) =>
          revision.status === "Pending"
      )
      .map((revision) => ({
        id: `rev-p-${revision.id}`,
        text: `Submit "${revision.title}"`,
        to: "/dashboard/revisions/pending",
      })),

    ...feedback
      .filter(
        (item) =>
          item.type === "clarification" &&
          item.status === "Open"
      )
      .map((item) => ({
        id: `fb-${item.id}`,
        text: `Clarification waiting: ${item.text}`,
        to: `/dashboard/feedback/details?id=${item.id}`,
      })),
  ];

  /* ==========================================
     DASHBOARD STATISTICS
  ========================================== */

  const statTiles = [
    {
      label: "Project Sections",
      value: components.length,
      sub: "Total",
      tone: "primary",
    },

    {
      label: "Approved",
      value: approvedCount,

      sub: `${
        components.length
          ? Math.round(
              (approvedCount /
                components.length) *
                100
            )
          : 0
      }% Complete`,

      tone: "good",
    },

    {
      label: "Pending Tasks",
      value: pendingTasks,
      sub: "Action Required",
      tone: "warn",
    },

    {
      label: "Completed Tasks",
      value: completedTasks,
      sub: "Finished",
      tone: "good",
    },

    {
      label: "Unresolved Feedback",
      value: unresolvedFeedbackCount,
      sub: "Needs Revision",
      tone: "bad",
    },

    {
      label: "Clarifications",
      value: pendingClarificationsCount,
      sub: "Awaiting Reply",
      tone: "info",
    },
  ];

  return (
    <div className="dashboard-page">

      {/* Project banner */}

      <div className="hero">
        <div className="hero-text">
          <div className="eyebrow">
            Project Workspace
          </div>

          <h1>{selectedProject.title}</h1>

          <p>
            {[
              selectedProject.subjectSection,
              selectedProject.professor,
            ]
              .filter(Boolean)
              .join(" • ")}
          </p>

          {selectedProject.description && (
            <p>
              {selectedProject.description}
            </p>
          )}
        </div>

        <div className="hero-actions">
          <Link
            className="btn ghost"
            to="/dashboard/feedback/all"
          >
            View Feedback
          </Link>

          {permissions.canRecordFeedback && (
            <Link
              className="btn"
              to="/dashboard/feedback/add"
              style={{ color: "#fff" }}
            >
              + Add Feedback
            </Link>
          )}
        </div>
      </div>

      {/* Six statistics tiles */}

      <div className="stat-tiles">
        {statTiles.map((tile) => (
          <div
            key={tile.label}
            className="stat-tile"
          >
            <span className="stat-label">
              {tile.label}
            </span>

            <strong className="stat-value">
              {tile.value}
            </strong>

            <span
              className={`stat-sub ${tile.tone}`}
            >
              {tile.sub}
            </span>
          </div>
        ))}
      </div>

      {/* Component progress and deadlines */}

      <div className="dash-split">
        <div className="card">
          <div className="card-head">
            <h3>Components Progress</h3>

            <span className="muted">
              Approved section progress: {overall}%
            </span>
          </div>

          <div style={{ marginBottom: 16 }}>
            <ProgressBar value={overall} />
          </div>

          {components.length === 0 ? (
            <Empty
              text="No components to display."
            />
          ) : (
            components.map((component) => (
              <div
                key={component.id}
                className="bar-row"
              >
                <span>
                  {component.name}{" "}

                  <StatusBadge
                    status={component.status}
                  />
                </span>

                <ProgressBar
                  value={component.progress}
                />

                <b>
                  {component.progress}%
                </b>
              </div>
            ))
          )}
        </div>

        <div className="card deadline-card">
          <div className="card-head">
            <h3>Upcoming Deadlines</h3>
          </div>

          {upcoming.length === 0 ? (
            <Empty
              text="No upcoming deadlines."
            />
          ) : (
            upcoming
              .slice(0, 4)
              .map((component) => {
                const days = daysUntil(
                  component.due
                );

                return (
                  <div
                    key={component.id}
                    className="deadline-item"
                  >
                    <div className="deadline-top">
                      <StatusBadge
                        status={component.status}
                      />

                      <span
                        className={
                          days < 0
                            ? "danger"
                            : days <= 7
                              ? "warn"
                              : "muted"
                        }
                      >
                        {days < 0
                          ? `${-days} day(s) overdue`
                          : days === 0
                            ? "Due today"
                            : `${days} day(s) left`}
                      </span>
                    </div>

                    <strong>
                      {component.name}
                    </strong>

                    <small className="muted">
                      Due:{" "}
                      {formatDate(component.due)}
                    </small>
                  </div>
                );
              })
          )}

          <Link
            className="btn ghost full-btn"
            to="/dashboard/components/list"
          >
            View All Components
          </Link>
        </div>
      </div>

      {/* Next actions and recent activities */}

      <div className="dash-split even">
        <div className="card">
          <div className="card-head">
            <h3>
              Pending (Next Required Actions)
              {" - "}
              {pendingActions.length}
            </h3>
          </div>

          {pendingActions.length === 0 ? (
            <Empty
              text="You're all caught up."
            />
          ) : (
            pendingActions.map((item) => (
              <Link
                key={item.id}
                to={item.to}
                className="list-row"
              >
                <span>{item.text}</span>
                <span>→</span>
              </Link>
            ))
          )}
        </div>

        <div className="card">
          <div className="card-head">
            <h3>Recent Activities</h3>

            <Link
              to="/dashboard/history/timeline"
            >
              View full timeline →
            </Link>
          </div>

          {history.length === 0 ? (
            <Empty
              text="No recent activities recorded."
            />
          ) : (
            history.slice(0, 6).map((entry) => (
              <CommitRow
                key={entry.id}
                entry={entry}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
