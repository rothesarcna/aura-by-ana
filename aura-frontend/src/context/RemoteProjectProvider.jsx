
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { useAuth } from "./AuthContext";
import { errorMessage } from "../services/apiClient";

import {
  deriveRevisions,
  projectApi,
  toNumber,
} from "../services/projectApi";

import {
  getProjectPermissions,
} from "../utils/projectPermissions";

import { defaultSettings } from "../data/mockData";
import { ProjectContext } from "./sharedProjectContext";

const EMPTY = {
  components: [],
  revisions: [],
  feedback: [],
  feedbackHistory: [],
  files: [],
  history: [],
  members: [],
  submissions: [],
  tasks: [],
};

const uid = (prefix) =>
  `${prefix}${Date.now().toString(36)}${Math.random()
    .toString(36)
    .slice(2, 6)}`;

const nowIso = () => new Date().toISOString();

const clone = (value) =>
  JSON.parse(JSON.stringify(value));

const storageKeyFor = (user) =>
  `aura_remote_v1:${user?.id}`;

const normalizeEmail = (value) =>
  String(value || "").trim().toLowerCase();

const initialLocal = () => ({
  selectedId: null,
  settings: clone(defaultSettings),
  files: {},
});

function loadLocal(key) {
  try {
    const raw = localStorage.getItem(key);

    if (raw) {
      const saved = JSON.parse(raw);
      const base = initialLocal();

      return {
        selectedId: saved.selectedId ?? null,
        files: saved.files || {},

        settings: {
          ...base.settings,
          ...saved.settings,

          notify: {
            ...base.settings.notify,
            ...saved.settings?.notify,
          },

          privacy: {
            ...base.settings.privacy,
            ...saved.settings?.privacy,
          },
        },
      };
    }
  } catch {
    // Invalid browser storage.
  }

  return initialLocal();
}

export function RemoteProjectProvider({ children }) {
  const { user, refreshUser } = useAuth();

  const [storageKey] = useState(
    () => storageKeyFor(user)
  );

  const [local, setLocal] = useState(
    () => loadLocal(storageKey)
  );

  const [projects, setProjects] = useState([]);
  const [workspaces, setWorkspaces] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notifications, setNotifications] = useState([]);

  const selectedId = local.selectedId;

  const selectedRef = useRef(selectedId);

  const refreshVersions = useRef({});

  useEffect(() => {
    selectedRef.current = selectedId;
  }, [selectedId]);

  /* ==========================================
     NOTIFICATIONS
  ========================================== */

  const loadNotifications = useCallback(async () => {
    try {
      setNotifications(
        await projectApi.listNotifications()
      );
    } catch {
      // Preserve existing notifications.
    }
  }, []);

  useEffect(() => {
    loadNotifications();

    const timer = setInterval(
      loadNotifications,
      60000
    );

    return () => clearInterval(timer);
  }, [loadNotifications]);

  /* ==========================================
     BROWSER-LOCAL PREFERENCES
  ========================================== */

  useEffect(() => {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify(local)
      );
    } catch {
      // Browser storage may be unavailable.
    }
  }, [local, storageKey]);

  /* ==========================================
     SERVER DATA
  ========================================== */

  const loadProjects = useCallback(async () => {
    const list = await projectApi.listProjects();

    setProjects(list);

    return list;
  }, []);

  const refresh = useCallback(
    async (projectId) => {
      const id = projectId ?? selectedRef.current;

      if (!id) {
        return loadProjects();
      }

      const version =
        (refreshVersions.current[id] || 0) + 1;

      refreshVersions.current[id] = version;

      const [project, workspaceData] =
        await Promise.all([
          projectApi.getProject(id),
          projectApi.loadWorkspace(id),
        ]);

      // Ignore an older request if a newer refresh
      // has already started for this project.
      if (refreshVersions.current[id] !== version) {
        return project;
      }

      const workspace = {
        components: workspaceData.components,
        tasks: workspaceData.tasks,
        members: workspaceData.members,
        submissions: workspaceData.submissions,
        history: workspaceData.history,

        feedback: workspaceData.feedbackAll.filter(
          (feedback) => feedback.status !== "Superseded"
        ),

        feedbackHistory: workspaceData.feedbackAll,
      };

      setProjects((list) =>
        list.some((p) => p.id === project.id)
          ? list.map((p) =>
              p.id === project.id ? project : p
            )
          : [project, ...list]
      );

      setWorkspaces((previous) => ({
        ...previous,
        [id]: workspace,
      }));

      loadNotifications();

      return project;
    },
    [loadProjects, loadNotifications]
  );

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const list = await projectApi.listProjects();

        if (cancelled) return;

        setProjects(list);

        const selected = selectedRef.current;

        if (
          selected &&
          list.some((p) => p.id === selected)
        ) {
          await refresh(selected);
        } else if (selected) {
          selectedRef.current = null;

          setLocal((previous) => ({
            ...previous,
            selectedId: null,
          }));
        }
      } catch (err) {
        if (!cancelled) {
          setError(errorMessage(err));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [refresh]);

  /* ==========================================
     REQUEST HANDLER
  ========================================== */

  const fail = (message) => {
    setError(message);
    return null;
  };

  const run = async (
    fn,
    {
      reload = true,
      list = false,
      projectId = selectedRef.current,
    } = {}
  ) => {
    let result;

    try {
      result = await fn();
      setError("");
    } catch (err) {
      setError(errorMessage(err));
      return null;
    }

    // A successful mutation must not be reported as
    // failed merely because a later refresh fails.
    try {
      if (list) {
        await loadProjects();
      }

      if (reload && projectId) {
        await refresh(projectId);
      }
    } catch (err) {
      setError(
        `Saved, but the workspace could not refresh. ${
          errorMessage(err)
        }`
      );
    }

    return result ?? true;
  };

  /* ==========================================
     DERIVED WORKSPACE
  ========================================== */

  const selectedProject =
    projects.find((p) => p.id === selectedId) || null;

  const ws =
    (
      selectedProject &&
      workspaces[selectedProject.id]
    ) || EMPTY;

  const files = [
    ...(ws.submissions || []),
    ...(
      (
        selectedProject &&
        local.files[selectedProject.id]
      ) || []
    ),
  ];

  const permissions = getProjectPermissions(
    user,
    selectedProject,
    ws.members
  );

  const data = {
    user,
    notifications,

    project: selectedProject
      ? {
          ...selectedProject,
          adviser: selectedProject.professor,
        }
      : {},

    ...EMPTY,
    ...ws,

    revisions: deriveRevisions(
      ws.components,
      ws.tasks
    ),

    files,
  };

  const compName = (id) =>
    ws.components.find(
      (component) => component.id === String(id)
    )?.name || "—";

  const memberName = (id) => {
    if (!id) return "Unassigned";

    const member = ws.members.find(
      (m) => m.id === String(id)
    );

    if (member) return member.name;

    const historicalTask = ws.tasks.find(
      (task) =>
        task.assignee === String(id) &&
        task.assigneeName
    );

    return historicalTask?.assigneeName ||
      "Former member";
  };

  const projectProgress = (project) =>
    project?.progress ?? 0;

  const sid = () => selectedRef.current;

  const patchLocalProject = (fn) =>
    setLocal((previous) => {
      const id = sid();

      return id ? fn(previous, id) : previous;
    });

  const isOwnerOf = (projectId) => {
    const project = projects.find(
      (p) => p.id === String(projectId)
    );

    return Boolean(
      project &&
      user?.id != null &&
      project.ownerId === String(user.id)
    );
  };

  const createTaskForComponent = (
    projectId,
    componentId,
    title
  ) =>
    projectApi.createTask(projectId, {
      title: String(title).trim(),
      componentId: toNumber(componentId),
      assigneeId: toNumber(
        permissions.defaultAssignee
      ),
      priority: "Medium",
      status: "To Do",
    });

  /* ==========================================
     PROJECT ACTIONS
  ========================================== */

  const actions = {
    reload: () =>
      run(
        () => Promise.resolve(),
        { list: true }
      ),

    addProject: (form) => {
      const rawMembers = Array.isArray(form.members)
        ? form.members
        : String(form.members || "").split(",");

      const emails = [
        ...new Set(
          rawMembers
            .map((member) =>
              normalizeEmail(
                typeof member === "object"
                  ? member.email
                  : member
              )
            )
            .filter(Boolean)
        ),
      ];

      const invalidEmail = emails.find(
        (email) =>
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      );

      if (invalidEmail) {
        return fail(
          `Enter a registered email address instead of "${invalidEmail}".`
        );
      }

      return run(
        () =>
          projectApi.createProject({
            title: form.title,
            type: form.type || "",
            startDate: form.startDate || "",
            status: form.status || "Pending",
            description: form.description || "",
            semester: form.semester || "",
            subjectSection: form.subjectSection || "",
            adviser: form.professor || "",
            deadline: form.deadline || null,
            members: emails,
          }),
        {
          reload: false,
          list: true,
        }
      );
    },

    updateProject: (id, patch) => {
      if (!isOwnerOf(id)) {
        return fail(
          "Only the project owner can edit project settings."
        );
      }

      const current = projects.find(
        (p) => p.id === String(id)
      );

      if (!current) {
        return fail("Project not found.");
      }

      const pick = (key) =>
        key in patch ? patch[key] : current[key];

      return run(
        () =>
          projectApi.updateProject(id, {
            title: pick("title"),
            type: pick("type"),
            adviser: pick("professor"),
            startDate: pick("startDate"),
            description: pick("description"),
            semester: pick("semester"),
            subjectSection: pick("subjectSection"),
            deadline: pick("deadline") || null,
            status: pick("status"),
          }),
        {
          projectId: String(id),
          reload: String(id) === sid(),
          list: true,
        }
      );
    },

    deleteProject: async (id) => {
      if (!isOwnerOf(id)) {
        return fail(
          "Only the project owner can archive this project."
        );
      }

      const ok = await run(
        () => projectApi.deleteProject(id),
        {
          reload: false,
          list: true,
        }
      );

      if (ok !== null) {
        const projectId = String(id);

        if (sid() === projectId) {
          selectedRef.current = null;
        }

        setLocal((previous) =>
          previous.selectedId === projectId
            ? {
                ...previous,
                selectedId: null,
              }
            : previous
        );

        setProjects((list) =>
          list.filter((p) => p.id !== projectId)
        );

        setWorkspaces((previous) => {
          const next = { ...previous };
          delete next[projectId];
          return next;
        });
      }

      return ok;
    },

    /* ========================================
       COMPONENT ACTIONS
    ======================================== */

    addComponent: (form) => {
      if (!permissions.canCreateComponent) {
        return fail("Project access is required.");
      }

      return run(() =>
        projectApi.createComponent(sid(), {
          name: form.name,
          description: form.description || "",
          type: form.type || null,
          dueDate: form.due || null,
          ownerId: toNumber(form.owner),
          status: form.status || "Pending",
        })
      );
    },

    updateComponent: (id, patch) => {
      if (!permissions.canEditComponent) {
        return fail("Project access is required.");
      }

      const current = ws.components.find(
        (component) => component.id === id
      );

      if (!current) {
        return fail("Component not found.");
      }

      const projectId = sid();

      return run(async () => {
        const result = await projectApi.updateComponent(
          projectId,
          id,
          {
            name: patch.name ?? current.name,

            description:
              patch.description ?? current.description,

            type: patch.type ?? current.type,

            dueDate:
              (patch.due ?? current.due) || null,


            ownerId: toNumber(
              "owner" in patch
                ? patch.owner
                : current.owner
            ),
          }
        );

        if (
          patch.status &&
          patch.status !== current.status
        ) {
          return projectApi.setComponentStatus(
            projectId,
            id,
            patch.status
          );
        }

        return result;
      }, { projectId });
    },

    deleteComponent: (id) => {
      if (!permissions.canArchiveComponent) {
        return fail(
          "Only the project owner can archive components."
        );
      }

      return run(() =>
        projectApi.deleteComponent(sid(), id)
      );
    },

    requestApproval: (id) =>
      run(() =>
        projectApi.setComponentStatus(
          sid(),
          id,
          "Submitted",
          "Adviser approval requested"
        )
      ),

    setApproval: (id, approval) => {
      const status = {
        Approved: "Approved",
        Rejected: "For Revision",
        Pending: "Under Review",
      }[approval] ?? "Pending";

      return run(() =>
        projectApi.setComponentStatus(
          sid(),
          id,
          status,
          `Adviser decision: ${approval}`
        )
      );
    },

    /* ========================================
       FEEDBACK ACTIONS
    ======================================== */

    addFeedback: ({
      componentId,
      type,
      givenBy,
      text,
      clarifiesFeedbackId,
    }) =>
      run(() =>
        projectApi.createFeedback(sid(), {
          componentId: toNumber(componentId),
          type,
          text: text.trim(),
          givenBy: givenBy?.trim() || null,

          clarifiesFeedbackId:
            toNumber(clarifiesFeedbackId),
        })
      ),

    reviseFeedback: (id, { text, reason }) =>
      run(() =>
        projectApi.reviseFeedback(sid(), id, {
          text: text.trim(),
          reason: reason?.trim() || null,
        })
      ),

    addReply: (feedbackId, text) =>
      run(() =>
        projectApi.addReply(
          sid(),
          feedbackId,
          text
        )
      ),

    setFeedbackStatus: (id, status) =>
      run(() =>
        projectApi.setFeedbackStatus(
          sid(),
          id,
          status
        )
      ),

    recordRevision: ({
      feedbackId,
      taskId,
      componentId,
      summary,
    }) =>
      run(() =>
        projectApi.recordRevision(sid(), {
          feedbackId: toNumber(feedbackId),
          taskId: toNumber(taskId),
          componentId: toNumber(componentId),
          summary: summary.trim(),
        })
      ),

    /* ========================================
       REVISION ACTIONS
    ======================================== */

    addRevision: ({
      componentId,
      title,
      tasks = [],
    }) => {
      if (!permissions.canCreateTask) {
        return fail("Project access is required.");
      }

      const projectId = sid();

      return run(async () => {
        const titles = tasks.length
          ? tasks
          : [title];

        for (const text of titles) {
          if (String(text || "").trim()) {
            await createTaskForComponent(
              projectId,
              componentId,
              text
            );
          }
        }
      }, { projectId });
    },

    addRevisionTask: (revisionId, text) => {
      if (!permissions.canCreateTask) {
        return fail("Project access is required.");
      }

      const projectId = sid();

      return run(
        () =>
          createTaskForComponent(
            projectId,
            revisionId,
            text
          ),
        { projectId }
      );
    },

    toggleTask: (revisionId, taskId) => {
      const task = ws.tasks.find(
        (t) => t.id === taskId
      );

      if (!task) {
        return fail("Task not found.");
      }

      if (!permissions.canUpdateTask(task)) {
        return fail(
          "You can only update tasks assigned to you."
        );
      }

      return run(() =>
        projectApi.setTaskStatus(
          sid(),
          taskId,
          task.status === "Done"
            ? "To Do"
            : "Done"
        )
      );
    },

    setRevisionStatus: (id, status) =>
      run(() =>
        projectApi.setComponentStatus(
          sid(),
          id,
          status
        )
      ),

    /* ========================================
       TASK ACTIONS
    ======================================== */

    addTask: ({
      title,
      description = "",
      assignee = "",
      componentId = "",
      due = "",
      feedbackId = "",
      status = "To Do",
      priority = "Medium",
    }) => {
      if (!permissions.canCreateTask) {
        return fail("Project access is required.");
      }

      if (!String(title || "").trim()) {
        return fail("Enter a task title.");
      }

      if (!feedbackId && !componentId) {
        return fail(
          "Choose a component or feedback item for this task."
        );
      }

      const assignedMember =
        !permissions.isOwner && !assignee
          ? permissions.defaultAssignee
          : assignee;

      if (
        !permissions.canAssignTaskTo(assignedMember)
      ) {
        return fail(
          "You cannot assign this task to the selected member."
        );
      }

      const body = {
        title: title.trim(),
        description: description.trim(),
        assigneeId: toNumber(assignedMember),
        dueDate: due || null,
        status,
        priority,
      };

      return run(() =>
        feedbackId
          ? projectApi.createFeedbackTask(
              sid(),
              feedbackId,
              body
            )
          : projectApi.createTask(sid(), {
              ...body,
              componentId: toNumber(componentId),
            })
      );
    },

    
updateTask: (id, patch) => {
  const task = ws.tasks.find(
    (item) =>
      String(item.id) === String(id)
  );

  if (!task) {
    return fail("Task not found.");
  }

  if (!permissions.canUpdateTask(task)) {
    return fail(
      "You can only update tasks assigned to you."
    );
  }

  const assignee =
    "assignee" in patch
      ? patch.assignee
      : task.assignee;

  const previousAssignee =
    String(task.assignee ?? "");

  const nextAssignee =
    String(assignee ?? "");

  const assignmentChanged =
    previousAssignee !== nextAssignee;

  if (
    assignmentChanged &&
    !permissions.canAssignTaskTo(assignee)
  ) {
    return fail(
      "You cannot assign this task to the selected member."
    );
  }

  const title = String(
    patch.title ?? task.title ?? ""
  ).trim();

  if (!title) {
    return fail(
      "Task title cannot be empty."
    );
  }

  const projectId = sid();

  return run(() =>
    projectApi.updateTask(
      projectId,
      id,
      {
        title,

        description:
          patch.description ??
          task.description ??
          "",

        assigneeId:
          toNumber(assignee),

        dueDate:
          (
            "due" in patch
              ? patch.due
              : task.due
          ) || null,

        priority:
          patch.priority ??
          task.priority ??
          "Medium",
      }
    )
  );
},


    setTaskStatus: (id, status) => {
      const task = ws.tasks.find(
        (t) => t.id === id
      );

      if (!task) {
        return fail("Task not found.");
      }

      if (!permissions.canUpdateTask(task)) {
        return fail(
          "You can only update tasks assigned to you."
        );
      }

      return run(() =>
        projectApi.setTaskStatus(
          sid(),
          id,
          status
        )
      );
    },

    deleteTask: (id) => {
      if (!permissions.canDeleteTask) {
        return fail(
          "Only the project owner can delete tasks."
        );
      }

      return run(() =>
        projectApi.deleteTask(sid(), id)
      );
    },

    /* ========================================
       MEMBERSHIP ACTIONS
    ======================================== */

    addMember: ({
      email,
      role = "Member",
      responsibilities,
    }) => {
      if (!permissions.canManageMembers) {
        return fail(
          "Only the project owner can add members."
        );
      }

      const normalizedEmail =
        normalizeEmail(email);

      if (!normalizedEmail) {
        return fail(
          "Enter a registered AURA email address."
        );
      }

      return run(() =>
        projectApi.addMember(sid(), {
          email: normalizedEmail,
          role,

          ...(responsibilities !== undefined
            ? {
                responsibilities: Array.isArray(
                  responsibilities
                )
                  ? responsibilities.join("\n")
                  : responsibilities,
              }
            : {}),
        })
      );
    },

    updateMember: (memberId, patch) => {
      if (!permissions.canManageMembers) {
        return fail(
          "Only the project owner can edit members."
        );
      }

      const body = {};

      if ("role" in patch) {
        body.role = patch.role;
      }

      if ("name" in patch) {
        body.name = patch.name;
      }

      if ("email" in patch) {
        body.email = normalizeEmail(patch.email);
      }

      if ("responsibilities" in patch) {
        body.responsibilities = Array.isArray(
          patch.responsibilities
        )
          ? patch.responsibilities.join("\n")
          : patch.responsibilities;
      }

      return run(() =>
        projectApi.updateMember(
          sid(),
          memberId,
          body
        )
      );
    },

    linkMember: (memberId, email) => {
      if (!permissions.canManageMembers) {
        return fail(
          "Only the project owner can link member accounts."
        );
      }

      const normalizedEmail =
        normalizeEmail(email);

      if (!normalizedEmail) {
        return fail(
          "Enter a registered AURA email address."
        );
      }

      return run(() =>
        projectApi.updateMember(
          sid(),
          memberId,
          { email: normalizedEmail }
        )
      );
    },

    removeMember: (memberId) => {
      const member = ws.members.find(
        (m) => m.id === memberId
      );

      if (!permissions.canRemoveMember(member)) {
        return fail(
          "This member cannot be removed."
        );
      }

      return run(() =>
        projectApi.removeMember(
          sid(),
          memberId
        )
      );
    },

    /* ========================================
       RESPONSIBILITIES
    ======================================== */

    setResponsibilities: (
      memberId,
      responsibilities
    ) => {
      if (!permissions.canManageResponsibilities) {
        return fail(
          "Only the project owner can manage responsibilities."
        );
      }

      const next = [
        ...new Set(
          responsibilities
            .map((text) => String(text).trim())
            .filter(Boolean)
        ),
      ].join("\n");

      if (next.length > 2000) {
        return fail(
          "Responsibilities must not exceed 2000 characters."
        );
      }

      return run(() =>
        projectApi.updateMember(
          sid(),
          memberId,
          { responsibilities: next }
        )
      );
    },

    addResponsibility: (memberId, text) => {
      const member = ws.members.find(
        (m) => m.id === memberId
      );

      if (!member) {
        return fail("Member not found.");
      }

      const value = String(text || "").trim();

      if (!value) {
        return fail("Enter a responsibility.");
      }

      return actions.setResponsibilities(
        memberId,
        [
          ...(member.responsibilities || []),
          value,
        ]
      );
    },

    updateResponsibility: (
      memberId,
      index,
      text
    ) => {
      const member = ws.members.find(
        (m) => m.id === memberId
      );

      if (!member) {
        return fail("Member not found.");
      }

      const value = String(text || "").trim();

      if (!value) {
        return fail(
          "A responsibility cannot be empty."
        );
      }

      const next = [
        ...(member.responsibilities || []),
      ];

      if (index < 0 || index >= next.length) {
        return fail("Responsibility not found.");
      }

      next[index] = value;

      return actions.setResponsibilities(
        memberId,
        next
      );
    },

    removeResponsibility: (memberId, index) => {
      const member = ws.members.find(
        (m) => m.id === memberId
      );

      if (!member) {
        return fail("Member not found.");
      }

      return actions.setResponsibilities(
        memberId,
        (member.responsibilities || []).filter(
          (_, i) => i !== index
        )
      );
    },

    /* ========================================
       FILES AND SUBMISSIONS
    ======================================== */

    setFileComponent: (fileId, componentId) =>
      patchLocalProject((previous, id) => ({
        ...previous,

        files: {
          ...previous.files,

          [id]: (previous.files[id] || []).map(
            (file) =>
              file.id === fileId
                ? { ...file, componentId }
                : file
          ),
        },
      })),

    addFile: ({
      kind,
      name,
      url,
      size,
      componentId,
    }) => {
      if (componentId && kind !== "reference") {
        return run(() =>
          projectApi.addSubmission(
            sid(),
            componentId,
            {
              reference: url || name,
              notes: name,
            }
          )
        );
      }

      const file = {
        id: uid("x"),
        kind,
        name,
        url,
        size,
        componentId,
        addedBy: user?.fullName || "You",
        date: nowIso(),
      };

      patchLocalProject((previous, id) => ({
        ...previous,

        files: {
          ...previous.files,

          [id]: [
            file,
            ...(previous.files[id] || []),
          ],
        },
      }));

      return undefined;
    },

    removeFile: (fileId) =>
      patchLocalProject((previous, id) => ({
        ...previous,

        files: {
          ...previous.files,

          [id]: (previous.files[id] || []).filter(
            (file) => file.id !== fileId
          ),
        },
      })),

    /* ========================================
       NOTIFICATION ACTIONS
    ======================================== */

    markRead: async (id) => {
      try {
        await projectApi.markNotificationRead(id);

        setNotifications((list) =>
          list.map((notification) =>
            notification.id === id
              ? { ...notification, read: true }
              : notification
          )
        );

        setError("");

        return true;
      } catch (err) {
        return fail(errorMessage(err));
      }
    },

    markAllRead: async (category) => {
      const ids = notifications
        .filter(
          (notification) =>
            !notification.read &&
            (
              !category ||
              notification.category === category
            )
        )
        .map((notification) => notification.id);

      const results = await Promise.allSettled(
        ids.map((id) =>
          projectApi.markNotificationRead(id)
        )
      );

      const successfulIds = new Set(
        ids.filter(
          (_, index) =>
            results[index].status === "fulfilled"
        )
      );

      setNotifications((list) =>
        list.map((notification) =>
          successfulIds.has(notification.id)
            ? { ...notification, read: true }
            : notification
        )
      );

      if (successfulIds.size !== ids.length) {
        return fail(
          "Some notifications could not be marked as read."
        );
      }

      setError("");

      return true;
    },

    /* ========================================
       USER PREFERENCES
    ======================================== */

    updateSettings: (patch) =>
      setLocal((previous) => ({
        ...previous,

        settings:
          typeof patch === "function"
            ? patch(previous.settings)
            : {
                ...previous.settings,
                ...patch,
              },
      })),

    resetData: () => {
      setLocal((previous) => ({
        ...initialLocal(),
        selectedId: previous.selectedId,
      }));

      refresh().catch((err) =>
        setError(errorMessage(err))
      );
    },
  };

  /* ==========================================
     PROJECT SELECTION
  ========================================== */

  const setSelectedProject = (project) => {
    const id = project ? String(project.id) : null;

    selectedRef.current = id;

    setLocal((previous) => ({
      ...previous,
      selectedId: id,
    }));

    setError("");

    if (id) {
      refresh(id).catch((err) =>
        setError(errorMessage(err))
      );
    }
  };

  if (loading) {
    return (
      <div
        style={{
          padding: 48,
          textAlign: "center",
          color: "#64748b",
        }}
      >
        Loading your projects...
      </div>
    );
  }

  return (
    <ProjectContext.Provider
      value={{
        data,
        user,
        setUser: refreshUser,

        settings: local.settings,
        setSettings: actions.updateSettings,

        projects,
        selectedProject,
        setSelectedProject,

        projectProgress,
        compName,
        memberName,

        permissions,
        actions,

        remote: true,
        loading,
        error,

        clearError: () => setError(""),
      }}
    >
      {children}
    </ProjectContext.Provider>
  );
}
