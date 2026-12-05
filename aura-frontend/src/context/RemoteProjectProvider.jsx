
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

import {
  findById,
  sameId,
  validateFeedbackEdit,
  validateFeedbackStatus,
  validateTaskCreation,
  validateRevision,
} from "../utils/feedbackLifecycle";

import {
  validateSubmission,
  validateReview,
} from "../utils/submissionLifecycle";

import {
  validateTaskDraft,
} from "../utils/taskValidation";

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
        selectedId: saved.selectedId == null ? null : String(saved.selectedId),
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
    async (projectId, returnWorkspace = false) => {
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
        if (returnWorkspace) {
          throw new Error(
            "The workspace is refreshing. Please try again."
          );
        }

        return project;
      }

      const workspace = {
        components: workspaceData.components,
        tasks: workspaceData.tasks,
        members: workspaceData.members,
        submissions: workspaceData.submissions,
        files: workspaceData.files,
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

      return returnWorkspace
        ? { project, workspace }
        : project;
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
    ...(ws.files || []),

    ...(ws.submissions || []).map((submission) => {
      const reference = submission.reference || "";
      const isLink = /^https?:\/\//i.test(reference);

      return {
        ...submission,
        id: `sub-${submission.id}`,
        submissionId: submission.id,
        kind: isLink ? "link" : "file",
        name: reference || `Submission v${submission.version}`,
        url: isLink ? reference : "",
        size: `v${submission.version}`,
        addedBy: submission.submittedBy,
        date: submission.submittedAt,
        source: "submission",
        isSubmission: true,
        canEdit: false,
        canDelete: false,
      };
    }),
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
          status: "Pending",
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

    submitWork: (id, { reference, notes = "" } = {}) => {
      const projectId = sid();

      const component = findById(
        ws.components,
        id
      );

      if (
        !component ||
        !sameId(component.projectId, projectId)
      ) {
        return fail("Select a valid project section.");
      }

      const validation = validateSubmission({
        component,
        submissions: ws.submissions || [],
        tasks: ws.tasks || [],
        feedback: ws.feedback || [],
        permissions,
        reference,
        notes,
      });

      if (validation) {
        return fail(validation);
      }

      return run(
        () =>
          projectApi.addSubmission(
            projectId,
            id,
            {
              reference: String(reference).trim(),
              notes: String(notes || "").trim(),
            }
          ),
        { projectId }
      );
    },

    requestApproval: (id, reference = "", notes = "") =>
      actions.submitWork(id, { reference, notes }),

    setApproval: (
      id,
      approval,
      note = "",
      expectedSubmissionId = null,
      reviewerName = null
    ) => {
      const projectId = sid();

      const component = findById(
        ws.components,
        id
      );

      if (
        !component ||
        !sameId(component.projectId, projectId)
      ) {
        return fail("Select a valid project section.");
      }

      const status = {
        Approved: "Approved",
        Rejected: "For Revision",
        Pending: "Under Review",
        "For Revision": "For Revision",
        "Under Review": "Under Review",
      }[approval];

      if (!status) {
        return fail("Select a valid review decision.");
      }

      const validation = validateReview({
        component,
        submissions: ws.submissions || [],
        tasks: ws.tasks || [],
        permissions,
        status,
        note,
        expectedSubmissionId,
        reviewerName,
      });

      if (validation) {
        return fail(validation);
      }

      return run(
        () =>
          projectApi.setComponentStatus(
            projectId,
            id,
            status,
            String(note || "").trim(),
            expectedSubmissionId,
            permissions.canRecordExternalReview
              ? String(reviewerName || "").trim() || null
              : null
          ),
        { projectId }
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
    }) => {
      const isClarification =
        String(type || "").toLowerCase() === "clarification" ||
        Boolean(clarifiesFeedbackId);

      if (isClarification && !permissions.canModifyWork) {
        return fail(
          "Only students can request clarification. Instructors can respond using replies."
        );
      }

      if (!permissions.canRecordFeedback) {
        return fail("Project access is required.");
      }

      const projectId = sid();

      const component = findById(
        ws.components,
        componentId
      );

      if (
        !component ||
        component.archived ||
        !sameId(component.projectId, projectId)
      ) {
        return fail("Select a valid project section.");
      }

      const content = String(text || "").trim();

      if (!content) {
        return fail("Enter the feedback or question.");
      }

      if (clarifiesFeedbackId) {
        const original = findById(
          ws.feedbackHistory,
          clarifiesFeedbackId
        );

        if (
          !original ||
          !sameId(original.projectId, projectId) ||
          !sameId(original.componentId, componentId)
        ) {
          return fail(
            "The clarification must belong to feedback in the same section."
          );
        }
      }

      return run(() =>
        projectApi.createFeedback(projectId, {
          componentId: toNumber(componentId),
          type,
          text: content,
          givenBy: givenBy?.trim() || null,
          clarifiesFeedbackId:
            toNumber(clarifiesFeedbackId),
        })
      );
    },

    reviseFeedback: (id, { text, reason }) => {
      if (!permissions.canRecordFeedback) {
        return fail("Project access is required.");
      }

      const projectId = sid();

      const feedback = findById(
        ws.feedbackHistory,
        id
      );

      const validation = validateFeedbackEdit({
        feedback,
        feedbackAll: ws.feedbackHistory,
        components: ws.components,
        projectId,
      });

      if (validation) {
        return fail(validation);
      }

      if (!permissions.canReviseFeedback(feedback)) {
        return fail(
          "Only the authorized author can revise this feedback."
        );
      }

      const content = String(text || "").trim();

      if (!content) {
        return fail("Enter the updated instructions.");
      }

      if (
        content === String(feedback.text || "").trim()
      ) {
        return fail(
          "The new instructions must differ from the previous version."
        );
      }

      return run(() =>
        projectApi.reviseFeedback(projectId, id, {
          text: content,
          reason: reason?.trim() || null,
        })
      );
    },

    addReply: (feedbackId, text) => {
      if (!permissions.canRecordFeedback) {
        return fail("Project access is required.");
      }

      const projectId = sid();

      const feedback = findById(
        ws.feedbackHistory,
        feedbackId
      );

      const validation = validateFeedbackEdit({
        feedback,
        feedbackAll: ws.feedbackHistory,
        components: ws.components,
        projectId,
      });

      if (validation) {
        return fail(validation);
      }

      const content = String(text || "").trim();

      if (!content) {
        return fail("Enter a reply.");
      }

      return run(() =>
        projectApi.addReply(
          projectId,
          feedbackId,
          content
        )
      );
    },

    setFeedbackStatus: (id, status) => {
      if (!permissions.canRecordFeedback) {
        return fail("Project access is required.");
      }

      const projectId = sid();

      const feedback = findById(
        ws.feedbackHistory,
        id
      );

      const validation = validateFeedbackStatus({
        feedback,
        feedbackAll: ws.feedbackHistory,
        components: ws.components,
        tasks: ws.tasks,
        projectId,
        status,
      });

      if (validation) {
        return fail(validation);
      }

      return run(() =>
        projectApi.setFeedbackStatus(
          projectId,
          id,
          status
        )
      );
    },

    recordRevision: ({
      feedbackId,
      taskId,
      componentId,
      summary,
    }) => {
      if (!permissions.canRecordRevision) {
        return fail("Project access is required.");
      }

      const projectId = sid();

      const validation = validateRevision({
        projectId,
        feedbackId,
        taskId,
        componentId,
        feedbackAll: ws.feedbackHistory,
        components: ws.components,
        tasks: ws.tasks,
        summary,
      });

      if (validation) {
        return fail(validation);
      }

      return run(() =>
        projectApi.recordRevision(projectId, {
          feedbackId: toNumber(feedbackId),
          taskId: toNumber(taskId),
          componentId: toNumber(componentId),
          summary: String(summary || "").trim(),
        })
      );
    },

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

      const validation = validateTaskCreation({
        projectId,
        componentId,
        components: ws.components,
        feedbackAll: ws.feedbackHistory,
      });

      if (validation) {
        return fail(validation);
      }

      const titles = (
        tasks.length ? tasks : [title]
      )
        .map((text) => String(text || "").trim())
        .filter(Boolean);

      if (!titles.length) {
        return fail("Enter at least one task title.");
      }

      if (
        !permissions.canAssignTaskTo(
          permissions.defaultAssignee
        )
      ) {
        return fail("No eligible task assignee.");
      }

      // Validate the entire batch before creating
      // any tasks. Include previously validated
      // draft titles to detect duplicates in the batch.
      const pendingTasks = [...(ws.tasks || [])];

      for (const text of titles) {
        const draftError = validateTaskDraft({
          tasks: pendingTasks,
          projectId,
          componentId,
          title: text,
        });

        if (draftError) {
          return fail(draftError);
        }

        pendingTasks.push({
          projectId,
          componentId,
          title: text,
          archived: false,
        });
      }

      return run(async () => {
        let createdCount = 0;

        try {
          for (const text of titles) {
            await createTaskForComponent(
              projectId,
              componentId,
              text
            );

            createdCount++;
          }
        } catch (err) {
          if (createdCount > 0) {
            // Earlier requests may already have
            // committed successfully.
            try {
              await refresh(projectId);
            } catch {
              // Preserve the original mutation error.
            }

            throw new Error(
              `${createdCount} of ${titles.length} tasks were created. ` +
              errorMessage(err)
            );
          }

          throw err;
        }
      }, { projectId });
    },

    addRevisionTask: (revisionId, text) => {
      if (!permissions.canCreateTask) {
        return fail("Project access is required.");
      }

      const projectId = sid();

      const validation = validateTaskCreation({
        projectId,
        componentId: revisionId,
        components: ws.components,
        feedbackAll: ws.feedbackHistory,
      });

      if (validation) {
        return fail(validation);
      }

      const title = String(text || "").trim();

      const draftError = validateTaskDraft({
        tasks: ws.tasks || [],
        projectId,
        componentId: revisionId,
        title,
      });

      if (draftError) {
        return fail(draftError);
      }

      if (
        !permissions.canAssignTaskTo(
          permissions.defaultAssignee
        )
      ) {
        return fail("No eligible task assignee.");
      }

      return run(
        () =>
          createTaskForComponent(
            projectId,
            revisionId,
            title
          ),
        { projectId }
      );
    },

    toggleTask: (revisionId, taskId) => {
      const task = findById(ws.tasks, taskId);

      if (!task || task.archived) {
        return fail("Task not found.");
      }

      if (!sameId(task.componentId, revisionId)) {
        return fail(
          "This task belongs to another project section."
        );
      }

      return actions.setTaskStatus(
        task.id,
        task.status === "Done" ? "To Do" : "Done"
      );
    },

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

      const cleanTitle =
        String(title ?? "").trim();

      const cleanDescription =
        String(description ?? "").trim();

      if (!cleanTitle) {
        return fail("Enter a task title.");
      }

      const projectId = sid();

      const validation = validateTaskCreation({
        projectId,
        componentId,
        feedbackId,
        components: ws.components,
        feedbackAll: ws.feedbackHistory,
      });

      if (validation) {
        return fail(validation);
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

      // Both manual and feedback-linked task creation
      // must use the same section-wide validation.
      const draftError = validateTaskDraft({
        tasks: ws.tasks || [],
        projectId,
        componentId,
        title: cleanTitle,
        description: cleanDescription,
      });

      if (draftError) {
        return fail(draftError);
      }

      const body = {
        title: cleanTitle,
        description: cleanDescription,
        assigneeId: toNumber(assignedMember),
        dueDate: due || null,
        status,
        priority,
      };

      return run(
        () =>
          feedbackId
            ? projectApi.createFeedbackTask(
                projectId,
                feedbackId,
                body
              )
            : projectApi.createTask(projectId, {
                ...body,
                componentId: toNumber(componentId),
              }),
        { projectId }
      );
    },

    updateTask: (id, patch) => {
      const projectId = sid();

      const task = findById(
        ws.tasks,
        id
      );

      if (
        !task ||
        task.archived ||
        !sameId(task.projectId, projectId)
      ) {
        return fail("Task not found.");
      }

      if (!permissions.canUpdateTask(task)) {
        return fail(
          "You can only update tasks assigned to you."
        );
      }

      const component = findById(
        ws.components,
        task.componentId
      );

      if (
        !component ||
        component.archived ||
        !sameId(component.projectId, projectId)
      ) {
        return fail(
          "The task's project section is unavailable."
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

      const description = String(
        patch.description ??
        task.description ??
        ""
      );

      // Exclude the task being edited and preserve
      // metadata editing when its normalized title
      // has not changed.
      const draftError = validateTaskDraft({
        tasks: ws.tasks || [],
        projectId,
        componentId: task.componentId,
        title,
        description,
        excludeTaskId: task.id,
        previousTitle: task.title,
      });

      if (draftError) {
        return fail(draftError);
      }

      return run(
        () =>
          projectApi.updateTask(
            projectId,
            id,
            {
              title,
              description,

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
          ),
        { projectId }
      );
    },

    setTaskStatus: (id, status) => {
      const projectId = sid();
      const task = findById(ws.tasks, id);

      if (
        !task ||
        task.archived ||
        !sameId(task.projectId, projectId)
      ) {
        return fail("Task not found.");
      }

      if (!permissions.canUpdateTask(task)) {
        return fail(
          "You can only update tasks assigned to you."
        );
      }

      const component = findById(
        ws.components,
        task.componentId
      );

      if (
        !component ||
        component.archived ||
        !sameId(component.projectId, projectId)
      ) {
        return fail(
          "The task's project section is unavailable."
        );
      }

      if (
        component.status === "Approved" &&
        status !== task.status &&
        status !== "Done"
      ) {
        return fail(
          "Completed tasks cannot be reopened and unfinished tasks may only be completed in an approved section."
        );
      }

      return run(
        () =>
          projectApi.setTaskStatus(
            projectId,
            task.id,
            status
          ),
        { projectId }
      );
    },

    deleteTask: (id) => {
      if (!permissions.canDeleteTask) {
        return fail(
          "Only the project owner can delete tasks."
        );
      }

      const projectId = sid();
      const task = findById(ws.tasks, id);

      if (
        !task ||
        task.archived ||
        !sameId(task.projectId, projectId)
      ) {
        return fail("Task not found.");
      }

      const component = findById(
        ws.components,
        task.componentId
      );

      if (
        !component ||
        component.archived ||
        !sameId(component.projectId, projectId)
      ) {
        return fail(
          "The task's project section is unavailable."
        );
      }

      if (component.status === "Approved") {
        return fail(
          "Tasks in approved sections cannot be archived."
        );
      }

      return run(
        () =>
          projectApi.deleteTask(
            projectId,
            task.id
          ),
        { projectId }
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

    setFileComponent: (fileId, componentId) => {
      const projectId = sid();
      const file = findById(ws.files || [], fileId);

      if (!file || !file.canEdit) {
        return fail("You cannot modify this document.");
      }

      if (componentId) {
        const component = findById(
          ws.components,
          componentId
        );

        if (
          !component ||
          component.archived ||
          !sameId(component.projectId, projectId)
        ) {
          return fail("Select a valid project section.");
        }
      }

      return run(
        () =>
          projectApi.updateFile(projectId, fileId, {
            name: file.name,
            url: file.url,
            componentId,
          }),
        { projectId }
      );
    },

    addFile: ({
      kind,
      name,
      url,
      file,
      componentId = "",
    }) => {
      const projectId = sid();

      if (!projectId || !permissions.canAccess) {
        return fail("Project access is required.");
      }

      if (componentId) {
        const component = findById(
          ws.components,
          componentId
        );

        if (
          !component ||
          component.archived ||
          !sameId(component.projectId, projectId)
        ) {
          return fail("Select a valid project section.");
        }
      }

      if (kind === "file") {
        if (!file || !file.size) {
          return fail("Select a non-empty file.");
        }

        if (file.size > 5 * 1024 * 1024) {
          return fail("Files cannot exceed 5 MB.");
        }

        return run(
          () =>
            projectApi.uploadFile(projectId, {
              file,
              name,
              componentId,
            }),
          { projectId }
        );
      }

      if (!["link", "reference"].includes(kind)) {
        return fail("Invalid document type.");
      }

      return run(
        () =>
          projectApi.addFileLink(projectId, {
            kind,
            name,
            url,
            componentId,
          }),
        { projectId }
      );
    },

    updateFile: (fileId, patch) => {
      const projectId = sid();
      const file = findById(ws.files || [], fileId);

      if (!file || !file.canEdit) {
        return fail("You cannot modify this document.");
      }

      return run(
        () =>
          projectApi.updateFile(projectId, fileId, {
            name: patch.name ?? file.name,
            url: patch.url ?? file.url,
            componentId:
              patch.componentId ?? file.componentId,
          }),
        { projectId }
      );
    },

    removeFile: (fileId) => {
      const projectId = sid();
      const file = findById(ws.files || [], fileId);

      if (!file || !file.canDelete) {
        return fail("You cannot remove this document.");
      }

      return run(
        () => projectApi.deleteFile(projectId, fileId),
        { projectId }
      );
    },

    downloadFile: (fileId) => {
      const projectId = sid();
      const file = findById(ws.files || [], fileId);

      if (!file || file.kind !== "file") {
        return fail("This document cannot be downloaded.");
      }

      return run(
        () =>
          projectApi.downloadFile(
            projectId,
            fileId,
            file.originalFilename || file.name
          ),
        { reload: false, projectId }
      );
    },

    /* ========================================
       NOTIFICATION ACTIONS
    ======================================== */

    openNotificationWorkspace: async (projectId) => {
      const id = String(projectId);

      const accessible = projects.some(
        (project) =>
          sameId(project.id, id) &&
          !project.archived
      );

      if (!accessible) {
        throw new Error(
          "This project is no longer available."
        );
      }

      const originalSelection = selectedRef.current;

      const { project, workspace } =
        await refresh(id, true);

      if (selectedRef.current !== originalSelection) {
        throw new Error(
          "Your selected project changed. Please try again."
        );
      }

      if (!project || project.archived) {
        throw new Error(
          "This project is no longer available."
        );
      }

      selectedRef.current = id;

      setLocal((previous) => ({
        ...previous,
        selectedId: id,
      }));

      setError("");

      return workspace;
    },

    markRead: async (id) => {
      try {
        const updated =
          await projectApi.markNotificationRead(id);

        setNotifications((list) =>
          list.map((notification) =>
            sameId(notification.id, id)
              ? { ...notification, ...updated, read: true }
              : notification
          )
        );

        setError("");

        return true;
      } catch (err) {
        return fail(errorMessage(err));
      }
    },

    markNotificationsRead: async (ids) => {
      try {
        const uniqueIds = [
          ...new Set(
            (ids || [])
              .filter((id) => id != null)
              .map(String)
          ),
        ];

        for (
          let offset = 0;
          offset < uniqueIds.length;
          offset += 500
        ) {
          const updated =
            await projectApi.markNotificationsRead(
              uniqueIds.slice(offset, offset + 500)
            );

          const updatedById = new Map(
            updated.map((item) => [
              String(item.id),
              item,
            ])
          );

          setNotifications((list) =>
            list.map((notification) =>
              updatedById.has(String(notification.id))
                ? {
                    ...notification,
                    ...updatedById.get(
                      String(notification.id)
                    ),
                  }
                : notification
            )
          );
        }

        setError("");

        return true;
      } catch (err) {
        return fail(errorMessage(err));
      }
    },

    markAllRead: async (category) => {
      try {
        if (!category) {
          const updated =
            await projectApi.markAllNotificationsRead();

          setNotifications(updated);
          setError("");

          return true;
        }

        const ids = notifications
          .filter(
            (notification) =>
              !notification.read &&
              notification.category === category
          )
          .map((notification) => notification.id);

        return actions.markNotificationsRead(ids);
      } catch (err) {
        return fail(errorMessage(err));
      }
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
