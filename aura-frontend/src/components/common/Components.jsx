
import { useEffect, useRef, useState } from "react";
import {
  Link,
  useSearchParams,
} from "react-router-dom";

import { useProject } from "../../context/ProjectContext";
import { STATUSES } from "../../data/mockData";

import {
  getProjectPermissions,
} from "../../utils/projectPermissions";

import ComponentForm from "./ComponentForm";

import {
  Card,
  EMPTY_FILTER,
  Empty,
  FilterBar,
  ProgressBar,
  StatusBadge,
  formatDate,
  inDates,
} from "../ui";

/* ==========================================
   SHARED HELPERS
========================================== */

const sameId = (a, b) =>
  a != null &&
  b != null &&
  String(a) === String(b);

const successful = (result) =>
  result !== null && result !== false;

/* ==========================================
   AUTOMATIC SECTION PROGRESS
========================================== */

const safeCount = (value) => {
  const number = Number(value);

  return Number.isFinite(number)
    ? Math.max(0, Math.trunc(number))
    : 0;
};

function SectionProgress({ component }) {
  const progress = Math.min(
    100,
    safeCount(component.progress)
  );

  const total = safeCount(
    component.totalTaskCount
  );

  const completed = safeCount(
    component.completedTaskCount
  );

  const remaining = safeCount(
    component.openTaskCount
  );

  return (
    <div style={{ display: "grid", gap: "6px" }}>
      <ProgressBar value={progress} />

      <small className="muted">
        {completed} of {total} tasks completed
      </small>

      {remaining > 0 && (
        <small className="muted">
          {remaining} remaining
        </small>
      )}

      {total === 0 &&
        component.status !== "Approved" && (
          <small className="muted">
            No tasks yet
          </small>
        )}

      {total === 0 &&
        component.status === "Approved" && (
          <small className="muted">
            Approved section
          </small>
        )}

      {component.approvalConflict && (
        <small className="danger" role="status">
          Approved with unfinished tasks
        </small>
      )}
    </div>
  );
}


/* ==========================================
   COMPONENT WORKSPACE
========================================== */

export default function Components({ view }) {
  const {
    data = {},
    actions = {},
    user,
    selectedProject,
    permissions: contextPermissions,
    error,
    clearError,
  } = useProject();

  const {
    components = [],
    files = [],
    feedback = [],
    revisions = [],
    members = [],
    project = {},
    tasks = [],
  } = data;

  const permissions =
    contextPermissions ||
    getProjectPermissions(
      user,
      selectedProject || project,
      members
    );

  const projectId =
    selectedProject?.id || project.id;

  const [params, setParams] =
    useSearchParams();

  const [formOpen, setFormOpen] =
    useState(false);

  const [editing, setEditing] =
    useState(null);

  const [f, setF] = useState({
    ...EMPTY_FILTER,
  });

  const [busyId, setBusyId] =
    useState(null);

  const [localError, setLocalError] =
    useState("");

  const busyRef = useRef(false);

  /* ========================================
     PROJECT SWITCH HANDLING
  ======================================== */

  useEffect(() => {
    setFormOpen(false);
    setEditing(null);
    setF({ ...EMPTY_FILTER });
    setLocalError("");
  }, [projectId]);

  /* ========================================
     FORM MANAGEMENT
  ======================================== */

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
    setLocalError("");
    clearError?.();
  };

  const openAddForm = () => {
    if (!permissions.canCreateComponent) {
      return;
    }

    clearError?.();
    setLocalError("");
    setEditing(null);
    setFormOpen(true);
  };

  const openEditForm = (component) => {
    if (!permissions.canEditComponent) {
      return;
    }

    clearError?.();
    setLocalError("");
    setEditing(component);
    setFormOpen(true);
  };

  /* ========================================
     COMPONENT OWNER DISPLAY
  ======================================== */

  const ownerName = (component) =>
    component.ownerName ||
    members.find((member) =>
      sameId(member.id, component.owner)
    )?.name ||
    (
      component.owner
        ? "Former member"
        : "Unassigned"
    );

  /* ========================================
     ASYNCHRONOUS OPERATIONS
  ======================================== */

  const execute = async (id, action) => {
    if (busyRef.current) {
      return false;
    }

    busyRef.current = true;

    setBusyId(id);
    setLocalError("");
    clearError?.();

    try {
      const result = await action();

      if (!successful(result)) {
        /*
         * RemoteProjectProvider already records
         * the server error.
         *
         * Do not create another generic alert
         * for the same failed operation.
         */
        return false;
      }

      return true;
    } catch (err) {
      setLocalError(
        err?.response?.data?.message ||
        err?.message ||
        "Something went wrong. Please try again."
      );

      return false;
    } finally {
      busyRef.current = false;
      setBusyId(null);
    }
  };

  /* ========================================
     SAVE COMPONENT
  ======================================== */

  const saveComponent = async (values) => {
    if (
      editing
        ? !permissions.canEditComponent
        : !permissions.canCreateComponent
    ) {
      setLocalError(
        "You do not have permission to save this component."
      );

      return null;
    }

    setLocalError("");

    const result = editing
      ? await actions.updateComponent(
          editing.id,
          values
        )
      : await actions.addComponent(values);

    if (successful(result)) {
      setFormOpen(false);
      setEditing(null);
      setLocalError("");

      /*
       * Do not clear the provider error here.
       * A successful mutation may still have
       * produced a workspace refresh warning.
       */
    }

    return result;
  };

  /* ========================================
     ARCHIVE COMPONENT
  ======================================== */

  const archiveComponent = async (component) => {
    if (!permissions.canArchiveComponent) {
      return;
    }

    if (busyRef.current) {
      return;
    }

    const confirmed = window.confirm(
      `Archive "${component.name}"? ` +
      "Its related records will no longer appear in the active workspace. " +
      "Historical records are preserved."
    );

    if (!confirmed) {
      return;
    }

    await execute(
      component.id,
      () =>
        actions.deleteComponent(
          component.id
        )
    );
  };

  /* ========================================
     COMPONENT FILTERING
  ======================================== */

  const query = String(f.q || "")
    .trim()
    .toLowerCase();

  const shownComponents =
    components.filter(
      (component) =>
        (
          !query ||
          `${component.name} ${component.description || ""}`
            .toLowerCase()
            .includes(query)
        ) &&
        (
          !f.status ||
          component.status === f.status
        ) &&
        (
          !f.member ||
          sameId(
            component.owner,
            f.member
          )
        ) &&
        inDates(
          component.due,
          f.from,
          f.to
        )
    );

  /* ========================================
     ERROR DISPLAY

     Provider errors are displayed by the
     global workspace error handler.

     Only display local errors here when
     no provider error is present.
  ======================================== */

  const requestError = error
    ? ""
    : localError;

  const errorMessage = requestError ? (
    <div
      className="alert error"
      role="alert"
    >
      {requestError}
    </div>
  ) : null;

  /* ========================================
     VIEW: COMPONENT LIST
  ======================================== */

  if (view === "list") {
    return (
      <>
        {errorMessage}

        {formOpen ? (
          <ComponentForm
            key={`${projectId}-${editing?.id || "new"}`}
            initial={editing}
            members={members}
            onCancel={closeForm}
            onSave={saveComponent}
          />
        ) : (
          permissions.canCreateComponent && (
            <div className="toolbar">
              <button
                type="button"
                className="btn"
                disabled={busyId !== null}
                onClick={openAddForm}
              >
                + Add component
              </button>
            </div>
          )
        )}

        <FilterBar
          value={f}
          onChange={setF}
          statuses={STATUSES}
          members={members}
          dateLabel="Due"
        />

        <Card>
          {components.length === 0 ? (
            <Empty
              text="No components yet. Add your first chapter, diagram, prototype or presentation."
            />
          ) : shownComponents.length === 0 ? (
            <Empty
              text="No components match your filters."
            />
          ) : (
            <div
              style={{
                overflowX: "auto",
              }}
            >
              <table className="table">
                <thead>
                  <tr>
                    <th>Component</th>
                    <th>Status</th>
                    <th>Progress</th>
                    <th>Due</th>
                    <th>Owner</th>
                    <th />
                  </tr>
                </thead>

                <tbody>
                  {shownComponents.map(
                    (component) => (
                      <tr key={component.id}>
                        <td>
                          <strong>
                            {component.name}
                          </strong>

                          {component.type && (
                            <div className="muted">
                              <small>
                                {component.type}
                              </small>
                            </div>
                          )}
                        </td>

                        <td>
                          <StatusBadge
                            status={
                              component.status
                            }
                          />
                        </td>

                        <td
                          style={{
                            minWidth: 120,
                          }}
                        >
                          <SectionProgress component={component} />
                        </td>

                        <td>
                          {formatDate(
                            component.due
                          )}

                          {component.overdue && (
                            <div className="danger">
                              <small>
                                Overdue
                              </small>
                            </div>
                          )}
                        </td>

                        <td>
                          {ownerName(component)}
                        </td>

                        <td
                          style={{
                            whiteSpace: "nowrap",
                          }}
                        >
                          <Link
                            to={`/dashboard/components/details?id=${component.id}`}
                          >
                            Details
                          </Link>

                          {" "}

                          {permissions.canEditComponent && (
                            <button
                              type="button"
                              className="btn ghost small"
                              disabled={
                                busyId !== null ||
                                formOpen
                              }
                              onClick={() =>
                                openEditForm(
                                  component
                                )
                              }
                            >
                              Edit
                            </button>
                          )}

                          {" "}

                          {permissions.canArchiveComponent && (
                            <button
                              type="button"
                              className="btn ghost small danger"
                              disabled={
                                busyId !== null ||
                                formOpen
                              }
                              onClick={() =>
                                archiveComponent(
                                  component
                                )
                              }
                            >
                              {sameId(
                                busyId,
                                component.id
                              )
                                ? "Archiving..."
                                : "Archive"}
                            </button>
                          )}
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </>
    );
  }

  /* ========================================
     VIEW: COMPONENT DETAILS
  ======================================== */

  if (view === "details") {
    const requestedId =
      params.get("id");

    const component = requestedId
      ? components.find((item) =>
          sameId(
            item.id,
            requestedId
          )
        )
      : components[0];

    if (!component) {
      return (
        <Card>
          {errorMessage}

          <Empty
            text={
              requestedId
                ? "This component is unavailable or has been archived."
                : "No component details available."
            }
          />

          <Link
            className="btn ghost"
            to="/dashboard/components/list"
          >
            Back to components
          </Link>
        </Card>
      );
    }

    /* ======================================
       CONNECTED WORKSPACE RECORDS
    ====================================== */

    const connectedFiles =
      files.filter((file) =>
        sameId(
          file.componentId,
          component.id
        )
      );

    const connectedFeedback =
      feedback.filter((item) =>
        sameId(
          item.componentId,
          component.id
        )
      );

    const connectedRevisions =
      revisions.filter((revision) =>
        sameId(
          revision.componentId,
          component.id
        )
      );

    const connectedTasks =
      tasks.filter((task) =>
        sameId(
          task.componentId,
          component.id
        )
      );

    const completedTasks = safeCount(
      component.completedTaskCount
    );

    const openTasks = safeCount(
      component.openTaskCount
    );

    return (
      <>
        {errorMessage}

        <div className="toolbar">
          <Link
            className="btn ghost"
            to="/dashboard/components/list"
          >
            Back to components
          </Link>

          <label>
            Component

            <select
              value={component.id}
              onChange={(event) =>
                setParams({
                  id: event.target.value,
                })
              }
            >
              {components.map((item) => (
                <option
                  key={item.id}
                  value={item.id}
                >
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* COMPONENT INFORMATION */}

        <Card title={component.name}>
          {component.description && (
            <p className="muted">
              {component.description}
            </p>
          )}

          <dl className="meta-grid">
            <div>
              <dt>Type</dt>

              <dd>
                {component.type || "Other"}
              </dd>
            </div>

            <div>
              <dt>Status</dt>

              <dd>
                <StatusBadge
                  status={component.status}
                />
              </dd>
            </div>

            <div>
              <dt>Adviser approval</dt>

              <dd>
                <StatusBadge
                  status={
                    component.approval ||
                    "Not Requested"
                  }
                />
              </dd>
            </div>

            <div>
              <dt>Due</dt>

              <dd>
                {formatDate(
                  component.due
                )}

                {component.overdue && (
                  <small
                    className="danger"
                    style={{
                      display: "block",
                    }}
                  >
                    Overdue
                  </small>
                )}
              </dd>
            </div>

            <div>
              <dt>Owner</dt>

              <dd>
                {ownerName(component)}
              </dd>
            </div>

            <div>
              <dt>Progress</dt>

              <dd>
                <SectionProgress component={component} />
              </dd>
            </div>
          </dl>
        </Card>

        {/* COMPONENT STATISTICS */}

        <div className="grid-3">
          <Card title="Feedback">
            <div className="big-number">
              {connectedFeedback.length}
            </div>
          </Card>

          <Card title="Open tasks">
            <div className="big-number">
              {openTasks}
            </div>
          </Card>

          <Card title="Completed tasks">
            <div className="big-number">
              {completedTasks}
            </div>
          </Card>
        </div>

        {/* FILES AND FEEDBACK */}

        <div className="grid-2">
          <Card title="Connected files & links">
            {connectedFiles.map((file) => (
              <div
                key={file.id}
                className="list-row"
              >
                <span>
                  {file.name}
                </span>
              </div>
            ))}

            {connectedFiles.length === 0 && (
              <Empty
                text="No files connected yet."
              />
            )}

            <Link
              to="/dashboard/files/by-component"
              className="btn ghost small"
            >
              Manage files
            </Link>
          </Card>

          <Card title="Feedback">
            {connectedFeedback.map(
              (item) => (
                <Link
                  key={item.id}
                  to={`/dashboard/feedback/details?id=${item.id}`}
                  className="list-row"
                >
                  <span>
                    {(item.text || "").length > 70
                      ? `${item.text.slice(0, 70)}…`
                      : item.text}
                  </span>

                  <StatusBadge
                    status={item.status}
                  />
                </Link>
              )
            )}

            {connectedFeedback.length === 0 && (
              <Empty text="No feedback yet." />
            )}

            <div className="btn-row">
              <Link
                to="/dashboard/feedback/all"
                className="btn ghost small"
              >
                Feedback journal
              </Link>

              {permissions.canRecordFeedback && (
                <Link
                  to={`/dashboard/feedback/add?componentId=${component.id}`}
                  className="btn small"
                >
                  Record feedback
                </Link>
              )}
            </div>
          </Card>
        </div>

        {/* REVISIONS AND NEXT ACTIONS */}

        <div className="grid-2">
          <Card title="Revisions">
            {connectedRevisions.map(
              (revision) => (
                <div
                  key={revision.id}
                  className="list-row"
                >
                  <span>
                    {revision.title}
                  </span>

                  <StatusBadge
                    status={revision.status}
                  />
                </div>
              )
            )}

            {connectedRevisions.length === 0 && (
              <Empty text="No revisions yet." />
            )}

            <Link
              to="/dashboard/revisions/pending"
              className="btn ghost small"
            >
              View submissions
            </Link>
          </Card>

          <Card title="Next actions">
            {component.status === "Approved" && (
              <p className="muted">
                This section is approved. New tasks cannot
                be added, completed tasks cannot be reopened,
                and existing tasks cannot be archived.
                Authorized members may complete remaining
                unfinished tasks.
              </p>
            )}
            {connectedTasks.map((task) => (
              <div
                key={task.id}
                className="list-row"
              >
                <span>
                  {task.title}

                  {task.feedbackId && (
                    <Link
                      to={`/dashboard/feedback/details?id=${task.feedbackId}`}
                      style={{ display: "block" }}
                    >
                      View related feedback
                    </Link>
                  )}
                </span>

                <StatusBadge
                  status={task.status}
                />
              </div>
            ))}

            {connectedTasks.length === 0 && (
              <Empty text="No actions yet." />
            )}

            <Link
              to="/dashboard/team/tasks"
              className="btn ghost small"
            >
              Manage next actions
            </Link>
          </Card>
        </div>
      </>
    );
  }

  /* ========================================
     VIEW: COMPONENT STATUS BOARD
  ======================================== */

  if (view === "status") {
    return (
      <>
        {errorMessage}

        <div className="board">
          {STATUSES.map((status) => {
            const list =
              components.filter(
                (component) =>
                  component.status === status
              );

            return (
              <div
                key={status}
                className="column"
              >
                <div className="column-head">
                  <StatusBadge
                    status={status}
                  />

                  <b>{list.length}</b>
                </div>

                {list.map((component) => (
                  <Link
                    key={component.id}
                    to={`/dashboard/components/details?id=${component.id}`}
                    className="kcard"
                  >
                    <strong>
                      {component.name}
                    </strong>

                    <small>
                      {ownerName(component)}
                    </small>

                    <small>
                      Due{" "}
                      {formatDate(
                        component.due
                      )}
                    </small>

                    {component.overdue && (
                      <small className="danger">
                        Overdue
                      </small>
                    )}

                    <SectionProgress component={component} />
                  </Link>
                ))}
              </div>
            );
          })}
        </div>
      </>
    );
  }

  /* ========================================
     VIEW: ADVISER APPROVAL

     Official adviser authorization remains
     enforced by the backend.

     Academic roles are descriptive and
     must not grant system permissions.

     Complete adviser integration is
     scheduled for FIX-007.
  ======================================== */

  return (
    <>
      {errorMessage}

      <Card>
        <p className="muted">
          Request adviser approval and track
          the review decision. Approval
          permissions are validated by the
          server.
        </p>

        {components.length === 0 ? (
          <Empty
            text="No components to approve."
          />
        ) : (
          <div
            style={{
              overflowX: "auto",
            }}
          >
            <table className="table">
              <thead>
                <tr>
                  <th>Component</th>
                  <th>Adviser</th>
                  <th>Approval</th>
                  <th />
                </tr>
              </thead>

              <tbody>
                {components.map(
                  (component) => {
                    const approval =
                      component.approval ||
                      "Not Requested";

                    const canRequest =
                      permissions.canAccess &&
                      (
                        approval ===
                          "Not Requested" ||
                        approval === "Rejected"
                      );

                    const canRecordDecision =
                      permissions.canAccess &&
                      approval === "Pending";

                    const isBusy = sameId(
                      busyId,
                      component.id
                    );

                    return (
                      <tr key={component.id}>
                        <td>
                          <Link
                            to={`/dashboard/components/details?id=${component.id}`}
                          >
                            {component.name}
                          </Link>
                        </td>

                        <td>
                          {project.adviser ||
                            project.professor ||
                            "Not specified"}
                        </td>

                        <td>
                          <StatusBadge
                            status={approval}
                          />
                        </td>

                        <td>
                          {canRequest && (
                            <button
                              type="button"
                              className="btn small"
                              disabled={
                                busyId !== null
                              }
                              onClick={() =>
                                execute(
                                  component.id,
                                  () =>
                                    actions.requestApproval(
                                      component.id
                                    )
                                )
                              }
                            >
                              {isBusy
                                ? "Saving..."
                                : "Request approval"}
                            </button>
                          )}

                          {canRecordDecision && (
                            <span
                              className="btn-row"
                              style={{
                                margin: 0,
                              }}
                            >
                              <button
                                type="button"
                                className="btn small"
                                disabled={
                                  busyId !== null
                                }
                                onClick={() =>
                                  execute(
                                    component.id,
                                    () =>
                                      actions.setApproval(
                                        component.id,
                                        "Approved"
                                      )
                                  )
                                }
                              >
                                Mark approved
                              </button>

                              <button
                                type="button"
                                className="btn ghost small danger"
                                disabled={
                                  busyId !== null
                                }
                                onClick={() =>
                                  execute(
                                    component.id,
                                    () =>
                                      actions.setApproval(
                                        component.id,
                                        "Rejected"
                                      )
                                  )
                                }
                              >
                                Mark rejected
                              </button>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  }
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
