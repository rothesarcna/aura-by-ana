import {
  getFeedbackTaskStats,
  getLatestFeedback,
  validateFeedbackEdit,
  validateFeedbackStatus,
  validateTaskCreation as validateLifecycleTaskCreation,
  validateRevision,
} from "../utils/feedbackLifecycle";

import { validateTaskDraft } from "../utils/taskValidation";

import {
  api,
  csrfClient,
  clearCsrfToken,
} from "../services/apiClient";

import {
  TEST_USER,
  TEST_PASSWORD,
  createTestFixtures,
} from "./testFixtures";

/*
 * In-memory simulation of the Spring Boot API.
 * Used exclusively by frontend integration tests.
 */

export function installFakeServer({
  authenticated = true,
  seeded = false,
} = {}) {
  const s = {
    seq: 100,
    projects: [],
    members: [],
    components: [],
    feedback: [],
    replies: [],
    tasks: [],
    history: [],
    notifications: [],
    submissions: [],
    files: [],
    accounts: [],
    requests: [],
    failNext: null,
    authenticated,
  };

  if (seeded) {
    Object.assign(s, createTestFixtures());
    s.seq = 10000;
  }

  s.accounts.push({
    ...TEST_USER,
    password: TEST_PASSWORD,
    passwordChangedAt: null,
  });

  let currentUserId = authenticated
    ? TEST_USER.id
    : null;

  let token = "test-csrf";

  clearCsrfToken();

  const id = () => ++s.seq;

  const now = () => new Date().toISOString();

  const today = () =>
    new Date().toISOString().slice(0, 10);

  const sameId = (a, b) =>
    String(a) === String(b);

  const currentUser = () =>
    s.accounts.find((u) =>
      sameId(u.id, currentUserId)
    );

  const publicUser = (user) => {
    const { password, ...safeUser } = user;
    return { ...safeUser };
  };

  const fail = (status, error) => {
    const e = new Error(error);

    e.response = {
      status,
      data: { error },
    };

    throw e;
  };

  const ok = (data, status = 200) => ({
    data,
    status,
  });

  const required = (value, field) => {
    if (
      typeof value !== "string" ||
      !value.trim()
    ) {
      fail(400, `${field} is required.`);
    }

    return value.trim();
  };

  const validatePassword = (password) => {
    if (
      typeof password !== "string" ||
      password.length < 8
    ) {
      fail(
        400,
        "Password must be at least 8 characters."
      );
    }

    if (
      new TextEncoder().encode(password).length > 72
    ) {
      fail(
        400,
        "Password must not exceed 72 UTF-8 bytes."
      );
    }
  };

  const validateEmail = (value) => {
    const email = required(
      value,
      "Email"
    ).toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      fail(400, "Enter a valid email address.");
    }

    return email;
  };

  const rotateCsrf = () => {
    token += "-new";
  };

  /* =====================================================
     HISTORY
     ===================================================== */

  const log = (
    projectId,
    type,
    message,
    extra = {}
  ) => {
    const user = currentUser();

    const entry = {
      id: id(),
      type,
      message,
      projectId,
      componentId: null,
      feedbackId: null,
      taskId: null,
      oldValue: null,
      newValue: null,
      actorId: user?.id ?? null,
      actorName: user?.fullName || "System",
      createdAt: now(),
      ...extra,
    };

    s.history.unshift(entry);

    return entry;
  };

  /* =====================================================
     DTO MAPPERS
     ===================================================== */

  const activeProjectTasks = (projectId) =>
    s.tasks.filter(
      (task) =>
        sameId(task.projectId, projectId) &&
        !task.archived &&
        s.components.some(
          (component) =>
            sameId(component.id, task.componentId) &&
            sameId(component.projectId, projectId) &&
            !component.archived
        )
    );

  const componentTasks = (component) =>
    activeProjectTasks(component.projectId).filter(
      (task) =>
        sameId(task.componentId, component.id)
    );

  const completionPercentage = (completed, total) =>
    total > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(completed * 100 / total)
          )
        )
      : 0;

  const componentStats = (component) => {
    const tasks = componentTasks(component);

    const completed = tasks.filter(
      (task) => task.status === "Done"
    ).length;

    const total = tasks.length;
    const open = total - completed;

    return {
      progress: component.archived
        ? 0
        : total > 0
          ? completionPercentage(completed, total)
          : component.status === "Approved"
            ? 100
            : 0,

      totalTaskCount: total,
      completedTaskCount: completed,
      openTaskCount: open,

      approvalConflict:
        !component.archived &&
        component.status === "Approved" &&
        open > 0,
    };
  };

  const memberDto = (m) => {
    const account = s.accounts.find(u => m.userId != null && sameId(u.id, m.userId));
    const project = s.projects.find(p => sameId(p.id, m.projectId));
    const tasks = activeProjectTasks(m.projectId).filter(
      (task) => sameId(task.assigneeId, m.id)
    );
    const completed = tasks.filter(t => t.status === "Done").length;
    return ({
    id: m.id,
    name: account?.fullName ?? m.name,
    accountRole: account?.role || null,
    email: account?.email ?? m.email,
    role: m.role,
    userId: m.userId,
    responsibilities: m.responsibilities || "",
    registered: Boolean(m.userId),
    active: m.active,
    owner: m.userId != null && sameId(project?.ownerId, m.userId),
    assignedTaskCount: tasks.length,
    completedTaskCount: completed,
    openTaskCount: tasks.length - completed,
    overdueTaskCount: tasks.filter(t => t.status !== "Done" && t.dueDate && t.dueDate < today()).length,
    ownedComponentCount: s.components.filter(c => sameId(c.projectId, m.projectId) && !c.archived && sameId(c.ownerId, m.id)).length,
    taskCompletionRate: tasks.length ? Math.round(completed * 100 / tasks.length) : 0,
  });
  };

  const projectDto = (p) => {
    const components = s.components.filter(
      (c) =>
        c.projectId === p.id &&
        !c.archived
    );

    const tasks = activeProjectTasks(p.id);

    const feedback = s.feedback.filter(
      (f) =>
        f.projectId === p.id &&
        f.status === "Open"
    );

    return {
      ...p,
      professor: p.adviser,

      progress: components.length
        ? Math.round(
            components.reduce(
              (sum, c) =>
                sum + (c.status === "Approved" && componentStats(c).openTaskCount === 0 ? 100 : 0),
              0
            ) / components.length
          )
        : 0,

      componentCount: components.length,

      openTaskCount: tasks.filter(
        (t) => t.status !== "Done"
      ).length,

      unresolvedFeedbackCount: feedback.length,

      members: s.members
        .filter(
          (m) =>
            m.projectId === p.id &&
            m.active
        )
        .map(memberDto),
    };
  };

  const componentDto = (c) => ({
    ...c,

    ownerName:
      s.members.find(
        (m) => m.id === c.ownerId
      )?.name ?? null,

    overdue: Boolean(
      c.dueDate &&
      c.dueDate < today() &&
      c.status !== "Approved"
    ),

    openFeedbackCount: s.feedback.filter(
      (f) =>
        f.componentId === c.id &&
        f.status === "Open"
    ).length,

    ...componentStats(c),
  });

  const feedbackDto = (f) => ({
    ...f,

    ...(() => {
      const sourceSubmission = s.submissions.find(
        (submission) =>
          sameId(submission.id, f.sourceSubmissionId) &&
          sameId(submission.projectId, f.projectId) &&
          sameId(submission.componentId, f.componentId)
      );

      return {
        sourceSubmissionId:
          sourceSubmission?.id ?? null,

        sourceSubmissionVersion:
          sourceSubmission?.version ?? null,

        sourceReviewSource:
          sourceSubmission?.reviewSource ?? null,
      };
    })(),

    ...(() => {
      const stats = getFeedbackTaskStats(
        f,
        s.feedback,
        activeProjectTasks(f.projectId)
      );

      return {
        totalTaskCount: stats.totalTaskCount,
        completedTaskCount: stats.completedTaskCount,
        openTaskCount: stats.openTaskCount,
      };
    })(),

    componentName: s.components.find(
      (c) => c.id === f.componentId
    )?.name,

    supersededById:
      s.feedback.find(
        (x) => x.previousFeedbackId === f.id
      )?.id ?? null,

    replies: s.replies
      .filter((r) => r.feedbackId === f.id)
      .map((r) => ({
        id: r.id,
        author: r.author,
        text: r.text,
        createdAt: r.createdAt,
      })),
  });

  const taskDto = (t) => ({
    ...t,

    assigneeName:
      s.members.find(
        (m) => m.id === t.assigneeId
      )?.name ?? null,

    overdue: Boolean(
      t.dueDate &&
      t.dueDate < today() &&
      t.status !== "Done"
    ),
  });

  /* =====================================================
     ACCESS VALIDATION
     ===================================================== */

  const canAccessProject = (project) => {
    if (
      sameId(
        project.ownerId,
        currentUserId
      )
    ) {
      return true;
    }

    return s.members.some(
      (m) =>
        m.projectId === project.id &&
        m.active &&
        sameId(m.userId, currentUserId)
    );
  };

  const findComponent = (
    projectId,
    componentId
  ) => {
    const component = s.components.find(
      (c) =>
        sameId(c.id, componentId) &&
        c.projectId === projectId &&
        !c.archived
    );

    if (!component) {
      fail(
        404,
        "Component not found in this project."
      );
    }

    return component;
  };

  const requireOwner = (projectId) => {
    const project = s.projects.find(p => sameId(p.id, projectId));
    if (!project || !sameId(project.ownerId, currentUserId)) fail(403, "Only the project owner can perform this action.");
  };
  const isOwner = projectId => s.projects.some(p => sameId(p.id, projectId) && sameId(p.ownerId, currentUserId));
  const ownMember = projectId => s.members.find(m => sameId(m.projectId, projectId) && m.active && sameId(m.userId, currentUserId));
  const requireTaskUpdate = task => {
    if (!isOwner(task.projectId) && (!ownMember(task.projectId) || !sameId(ownMember(task.projectId).id, task.assigneeId))) fail(403, "You can only update tasks assigned to you.");
  };
  const registeredAccount = value => {
    const email = validateEmail(value);
    const account = s.accounts.find(u => u.email.toLowerCase() === email);
    if (!account) fail(400, "No registered account found for this email.");
    return account;
  };
  const validateAssignee = (
    projectId,
    memberId
  ) => {
    if (
      memberId === null ||
      memberId === undefined ||
      memberId === ""
    ) {
      if (!isOwner(projectId)) fail(403, "Project members must assign their tasks to themselves.");
      return null;
    }

    const member = s.members.find(
      (m) =>
        sameId(m.id, memberId) &&
        m.projectId === projectId &&
        m.active
    );

    if (!member) {
      fail(
        400,
        "The assignee must be an active member of this project."
      );
    }

    if (!member.userId) fail(400, "This member is not linked to a registered AURA account.");
    if (!isOwner(projectId) && !sameId(member.userId, currentUserId)) fail(403, "Only the project owner can assign tasks to other team members.");
    return member.id;
  };

  /* =====================================================
     TASK CREATION
     ===================================================== */

  function validateTaskCreation(component) {
    if (component.status === "Approved") {
      fail(
        400,
        "Reopen the approved section before adding tasks."
      );
    }
  }

  function validateTaskStatusChange(task, status) {
    if (!["To Do", "In Progress", "Needs Clarification", "Done"].includes(status)) {
      fail(400, "Invalid task status.");
    }

    const component = findComponent(
      task.projectId,
      task.componentId
    );

    if (
      component.status === "Approved" &&
      status !== task.status &&
      status !== "Done"
    ) {
      fail(
        400,
        "Reopen the approved section before reopening tasks."
      );
    }
  }

  function feedbackToReopen(task, status) {
    if (status === "Done" || task.feedbackId == null) {
      return null;
    }

    const linked = s.feedback.find(
      (item) => sameId(item.id, task.feedbackId)
    );

    if (
      !linked ||
      !sameId(linked.projectId, task.projectId) ||
      !sameId(linked.componentId, task.componentId)
    ) {
      fail(400, "The task has an invalid feedback relationship.");
    }

    const latest = getLatestFeedback(
      linked,
      s.feedback
    );

    const validation = validateFeedbackEdit({
      feedback: latest,
      feedbackAll: s.feedback,
      components: s.components,
      projectId: task.projectId,
    });

    if (validation) {
      fail(400, validation);
    }

    return latest.status === "Resolved"
      ? latest
      : null;
  }

  function reopenLinkedFeedback(task, feedback) {
    if (!feedback) return;

    feedback.status = "Open";
    feedback.resolvedAt = null;

    log(
      task.projectId,
      "Status Change",
      `Reopened feedback because linked task "${task.title}" requires further work.`,
      {
        componentId: task.componentId,
        feedbackId: feedback.id,
        taskId: task.id,
        oldValue: "Resolved",
        newValue: "Open",
      }
    );
  }

  function validateTaskArchive(task) {
    const component = findComponent(
      task.projectId,
      task.componentId
    );

    if (component.status === "Approved") {
      fail(
        400,
        "Reopen the approved section before removing tasks."
      );
    }
  }

  function createTask(
    projectId,
    body,
    feedback = null
  ) {
    if (body.feedbackId != null) {
      if (feedback && !sameId(feedback.id, body.feedbackId)) {
        fail(400, "Invalid task feedback relationship.");
      }

      if (!feedback) {
        feedback = s.feedback.find(
          (item) =>
            sameId(item.id, body.feedbackId) &&
            sameId(item.projectId, projectId)
        );

        if (!feedback) {
          fail(404, "Feedback not found in this project.");
        }
      }
    }

    const status = body.status ?? "To Do";

    if (!["To Do", "In Progress", "Needs Clarification", "Done"].includes(status)) {
      fail(400, "Invalid task status.");
    }

    const componentId =
      feedback?.componentId ??
      body.componentId ??
      null;

    if (componentId === null) {
      fail(400, "A project section is required.");
    }

    const component = findComponent(
      projectId,
      componentId
    );

    validateTaskCreation(component);

    const lifecycleError = validateLifecycleTaskCreation({
      projectId,
      componentId: body.componentId ?? componentId,
      feedbackId: feedback?.id,
      components: s.components,
      feedbackAll: s.feedback,
    });

    if (lifecycleError) {
      fail(400, lifecycleError);
    }

    if (
      body.feedbackId != null &&
      !sameId(body.feedbackId, feedback?.id)
    ) {
      fail(400, "Invalid task feedback relationship.");
    }

    const draftError = validateTaskDraft({
      tasks: s.tasks,
      projectId,
      componentId,
      title: body.title,
      description: body.description,
    });

    if (draftError) fail(400, draftError);

    const task = {
      id: id(),
      projectId,

      componentId:
        componentId === null
          ? null
          : Number(componentId),

      feedbackId: feedback?.id ?? null,

      title: required(body.title, "Task title"),

      description: body.description || null,

      priority: body.priority || "Medium",

      status,

      completedAt:
        status === "Done" ? now() : null,

      assigneeId: validateAssignee(
        projectId,
        body.assigneeId
      ),

      dueDate: body.dueDate || null,

      archived: false,

      createdAt: now(),
    };

    s.tasks.push(task);

    log(
      projectId,
      "Task",
      `Created task "${task.title}"`,
      {
        componentId: task.componentId,
        feedbackId: task.feedbackId,
        taskId: task.id,
      }
    );

    return taskDto(task);
  }

  /* =====================================================
     API ROUTER
     ===================================================== */

  function route(
    method,
    url,
    body = {},
    params = {}
  ) {
    let m;

    /* ================= CSRF ================= */

    if (
      url === "/auth/csrf" &&
      method === "get"
    ) {
      return ok({
        token,
        headerName: "X-CSRF-TOKEN",
      });
    }

    /* ================= REGISTER ================= */

    if (
      url === "/auth/register" &&
      method === "post"
    ) {
      const fullName = required(
        body.fullName,
        "Full name"
      );

      const studentId = required(
        body.studentId,
        "Student ID"
      );

      const email = validateEmail(body.email);

      const course = required(
        body.course,
        "Course"
      );

      validatePassword(body.password);

      if (
        s.accounts.some(
          (u) =>
            u.email.toLowerCase() === email
        )
      ) {
        fail(
          400,
          "An account with this email already exists."
        );
      }

      if (
        s.accounts.some(
          (u) =>
            u.studentId.toLowerCase() ===
            studentId.toLowerCase()
        )
      ) {
        fail(
          400,
          "This Student ID is already registered."
        );
      }

      const account = {
        id: id(),
        fullName,
        studentId,
        email,
        course,
        role: "student",
        password: body.password,
        passwordChangedAt: null,
      };

      s.accounts.push(account);

      return ok(publicUser(account));
    }

    /* ================= LOGIN ================= */

    if (
      url === "/auth/login" &&
      method === "post"
    ) {
      const identifier = String(
        body.identifier || ""
      )
        .trim()
        .toLowerCase();

      const user = s.accounts.find(
        (u) =>
          u.email.toLowerCase() === identifier ||
          u.studentId.toLowerCase() === identifier
      );

      if (
        !user ||
        user.password !== body.password
      ) {
        fail(
          401,
          "Invalid email or password."
        );
      }

      currentUserId = user.id;
      s.authenticated = true;

      rotateCsrf();

      return ok(publicUser(user));
    }

    /* ================= AUTH GUARD ================= */

    if (
      !s.authenticated ||
      !currentUser()
    ) {
      fail(401, "Sign in first.");
    }

    const user = currentUser();

    /* ================= CURRENT USER ================= */

    if (
      url === "/auth/me" &&
      method === "get"
    ) {
      return ok(publicUser(user));
    }

    /* ================= LOGOUT ================= */

    if (
      url === "/auth/logout" &&
      method === "post"
    ) {
      s.authenticated = false;
      currentUserId = null;

      rotateCsrf();

      return ok(null, 204);
    }

    /* ================= PROFILE ================= */

    if (
      url === "/auth/profile" &&
      method === "put"
    ) {
      const fullName = required(
        body.fullName,
        "Full name"
      );

      const email = validateEmail(body.email);

      const studentId = required(
        body.studentId,
        "Student ID"
      );

      if (
        s.accounts.some(
          (u) =>
            u.id !== user.id &&
            u.email.toLowerCase() === email
        )
      ) {
        fail(
          400,
          "This email is already used by another account."
        );
      }

      if (
        s.accounts.some(
          (u) =>
            u.id !== user.id &&
            u.studentId.toLowerCase() ===
              studentId.toLowerCase()
        )
      ) {
        fail(
          400,
          "This Student ID is already used by another account."
        );
      }

      Object.assign(user, {
        fullName,
        email,
        studentId,
      });

      return ok(publicUser(user));
    }

    /* ================= PASSWORD ================= */

    if (
      url === "/auth/change-password" &&
      method === "put"
    ) {
      if (
        user.password !== body.currentPassword
      ) {
        fail(
          400,
          "Current password is incorrect."
        );
      }

      validatePassword(body.newPassword);

      if (
        body.currentPassword === body.newPassword
      ) {
        fail(
          400,
          "New password must differ from your current password."
        );
      }

      user.password = body.newPassword;
      user.passwordChangedAt = now();

      return ok({
        message: "Password updated successfully",
      });
    }

    /* ================= USER PROFILE ACCESS ================= */

    if (
      (m = url.match(/^\/auth\/(\d+)$/)) &&
      method === "get"
    ) {
      if (!sameId(m[1], user.id)) {
        fail(
          403,
          "You cannot access another user's profile."
        );
      }

      return ok(publicUser(user));
    }

    /* ================= NOTIFICATIONS ================= */

    const accessibleNotifications = () =>
      s.notifications.filter((notification) => {
        if (
          !sameId(
            notification.userId ?? TEST_USER.id,
            user.id
          )
        ) {
          return false;
        }

        if (notification.projectId == null) {
          return true;
        }

        const project = s.projects.find(
          (p) =>
            sameId(p.id, notification.projectId) &&
            !p.archived
        );

        return Boolean(
          project && canAccessProject(project)
        );
      });

    const markNotificationRead = (notification) => {
      notification.read = true;
      notification.readAt =
        notification.readAt || now();

      return notification;
    };

    if (
      url === "/notifications" &&
      method === "get"
    ) {
      return ok(accessibleNotifications());
    }

    if (
      url === "/notifications/read-all" &&
      method === "patch"
    ) {
      const notifications =
        accessibleNotifications();

      notifications.forEach(markNotificationRead);

      return ok(notifications);
    }

    if (
      url === "/notifications/read-batch" &&
      method === "patch"
    ) {
      if (
        !Array.isArray(body?.ids) ||
        body.ids.length === 0 ||
        body.ids.length > 500 ||
        body.ids.some(
          (id) => !Number.isInteger(id) || id <= 0
        )
      ) {
        fail(400, "Invalid notification IDs.");
      }

      const ids = new Set(
        body.ids.map(String)
      );

      const selected =
        accessibleNotifications().filter(
          (notification) =>
            ids.has(String(notification.id))
        );

      if (selected.length !== ids.size) {
        fail(
          404,
          "One or more notifications could not be found."
        );
      }

      selected.forEach(markNotificationRead);

      return ok(selected);
    }

    if (
      (m = url.match(
        /^\/notifications\/(\d+)\/read$/
      )) &&
      method === "patch"
    ) {
      const notification =
        accessibleNotifications().find(
          (n) => sameId(n.id, m[1])
        );

      if (!notification) {
        fail(404, "Notification not found.");
      }

      return ok(
        markNotificationRead(notification)
      );
    }

/* ================= PROJECT LIST ================= */

    if (
      method === "get" &&
      url === "/projects"
    ) {
      return ok(
        s.projects
          .filter(
            (p) =>
              !p.archived &&
              canAccessProject(p)
          )
          .map(projectDto)
      );
    }

    /* ================= CREATE PROJECT ================= */

    if (
      method === "post" &&
      url === "/projects"
    ) {
      const title = required(
        body.title,
        "Project title"
      );

      const initialAccounts = [...new Set((body.members || []).map(email => validateEmail(email)))].map(registeredAccount).filter(a => !sameId(a.id, user.id));
      const project = {
        id: id(),
        title,
        type: body.type || null,
        adviser: body.adviser || null,
        startDate: body.startDate || null,
        description: body.description || null,
        semester: body.semester || null,
        subjectSection:
          body.subjectSection || null,
        deadline: body.deadline || null,
        status: body.status || "Pending",
        ownerId: user.id,
        archived: false,
        createdAt: now(),
      };

      s.projects.push(project);

      s.members.push({
        id: id(),
        projectId: project.id,
        userId: user.id,
        name: user.fullName,
        email: user.email,
        role: "Team Leader",
        responsibilities: "",
        active: true,
      });

      initialAccounts.forEach((account) => {
        s.members.push({
          id: id(),
          projectId: project.id,
          userId: account.id,
          name: account.fullName,
          email: account.email,
          role: "Member",
          responsibilities: "",
          active: true,
        });
      });

      log(
        project.id,
        "Project",
        `Created project "${project.title}"`
      );

      return ok(projectDto(project), 201);
    }

    /* =====================================================
       PROJECT WORKSPACE ROUTES
       ===================================================== */

    if (
      (m = url.match(
        /^\/projects\/(\d+)(\/.*)?$/
      ))
    ) {
      const pid = Number(m[1]);

      const rest = m[2] || "";

      const project = s.projects.find(
        (p) =>
          p.id === pid &&
          !p.archived
      );

      if (
        !project ||
        !canAccessProject(project)
      ) {
        fail(404, "Project not found.");
      }

      /* ================= PROJECT FILE MANAGEMENT ================= */

      if (rest === "/files" || rest.startsWith("/files/")) {
        const documents = () =>
          s.files.filter(
            (file) =>
              sameId(file.projectId, pid) &&
              !file.archived
          );

        const canModify = (file) =>
          sameId(project.ownerId, user.id) ||
          sameId(file.addedById, user.id);

        const dto = (file) => {
          const { content, archived, ...metadata } = file;

          return {
            ...metadata,
            canEdit: canModify(file),
            canDelete: canModify(file),
          };
        };

        const validateName = (value) => {
          const name = String(value || "").trim();

          if (!name || name.length > 255) {
            fail(400, "Invalid document name.");
          }

          return name;
        };

        const validateUrl = (value) => {
          let parsed;

          try {
            parsed = new URL(String(value || "").trim());
          } catch {
            fail(400, "Invalid document URL.");
          }

          if (
            !["http:", "https:"].includes(parsed.protocol) ||
            !parsed.hostname ||
            parsed.username ||
            parsed.password ||
            parsed.href.length > 2048
          ) {
            fail(400, "Invalid document URL.");
          }

          return parsed.href;
        };

        const resolveSection = (value, currentId = null) => {
          if (value == null || value === "") return null;

          if (sameId(value, currentId)) return Number(value);

          const component = s.components.find(
            (item) =>
              sameId(item.id, value) &&
              sameId(item.projectId, pid) &&
              !item.archived
          );

          if (!component) {
            fail(404, "Project section not found.");
          }

          return component.id;
        };

        const preventDuplicate = (kind, url, excludedId = null) => {
          if (
            documents().some(
              (file) =>
                file.kind === kind &&
                file.url === url &&
                !sameId(file.id, excludedId)
            )
          ) {
            fail(409, "This document URL already exists.");
          }
        };

        const createDocument = (values) => {
          const file = {
            id: id(),
            projectId: pid,
            componentId: null,
            kind: "LINK",
            name: "",
            url: null,
            originalFilename: null,
            contentType: null,
            sizeBytes: null,
            addedById: user.id,
            addedBy: user.fullName,
            createdAt: now(),
            updatedAt: now(),
            archived: false,
            ...values,
          };

          s.files.push(file);

          return ok(dto(file), 201);
        };

        if (rest === "/files") {
          if (method === "get") {
            return ok(
              documents()
                .sort((a, b) => b.id - a.id)
                .map(dto)
            );
          }

          if (method === "post") {
            const kind = String(body.kind || "").toUpperCase();

            if (!["LINK", "REFERENCE"].includes(kind)) {
              fail(400, "Invalid document type.");
            }

            const name = validateName(body.name);
            const url = validateUrl(body.url);
            const componentId = resolveSection(body.componentId);

            preventDuplicate(kind, url);

            return createDocument({
              kind,
              name,
              url,
              componentId,
            });
          }
        }

        if (rest === "/files/upload" && method === "post") {
          if (!(body instanceof FormData)) {
            fail(400, "Multipart form data is required.");
          }

          const upload = body.get("file");

          if (!upload || !upload.size) {
            fail(400, "Select a non-empty file.");
          }

          if (upload.size > 5 * 1024 * 1024) {
            fail(400, "Files cannot exceed 5 MB.");
          }

          const filename = String(upload.name || "")
            .split(/[\\/]/)
            .pop();

          const extension = filename
            .split(".")
            .pop()
            .toLowerCase();

          const allowed = [
            "pdf", "doc", "docx",
            "xls", "xlsx",
            "ppt", "pptx",
            "txt", "csv",
            "png", "jpg", "jpeg",
          ];

          if (!allowed.includes(extension)) {
            fail(400, "Unsupported file type.");
          }

          return createDocument({
            kind: "FILE",
            name: validateName(body.get("name") || filename),
            originalFilename: filename,
            contentType: upload.type || "application/octet-stream",
            sizeBytes: upload.size,
            componentId: resolveSection(body.get("componentId")),
            content: upload,
          });
        }

        const fileRoute = rest.match(
          /^\/files\/(\d+)(\/download)?$/
        );

        if (fileRoute) {
          const file = documents().find(
            (item) => sameId(item.id, fileRoute[1])
          );

          if (!file) {
            fail(404, "Document not found.");
          }

          if (fileRoute[2] === "/download") {
            if (method === "get") {
              if (file.kind !== "FILE" || !file.content) {
                fail(400, "Document is not downloadable.");
              }

              return ok(file.content);
            }
          } else {
            if (method === "get") {
              return ok(dto(file));
            }

            if (method === "put") {
              if (!canModify(file)) {
                fail(403, "You cannot modify this document.");
              }

              const name = validateName(body.name);

              const componentId = resolveSection(
                body.componentId,
                file.componentId
              );

              let url = null;

              if (file.kind === "FILE") {
                if (String(body.url || "").trim()) {
                  fail(400, "Uploaded files cannot have a URL.");
                }
              } else {
                url = validateUrl(body.url);
                preventDuplicate(file.kind, url, file.id);
              }

              Object.assign(file, {
                name,
                url,
                componentId,
                updatedAt: now(),
              });

              return ok(dto(file));
            }

            if (method === "delete") {
              if (!canModify(file)) {
                fail(403, "You cannot remove this document.");
              }

              file.archived = true;
              file.updatedAt = now();

              return ok(null, 204);
            }
          }
        }

        fail(404, "Document endpoint not found.");
      }

      /* ================= PROJECT DETAILS ================= */

      if (rest === "") {
        if (method === "get") {
          return ok(projectDto(project));
        }

        if (method === "put") {
          requireOwner(pid);
          const title = required(
            body.title,
            "Project title"
          );

          Object.assign(project, {
            title,
            type: body.type ?? project.type,
            adviser:
              body.adviser ?? project.adviser,
            description:
              body.description ??
              project.description,
            semester:
              body.semester ?? project.semester,
            subjectSection:
              body.subjectSection ??
              project.subjectSection,
            deadline:
              body.deadline ?? project.deadline,
            status:
              body.status ?? project.status,
            startDate:
              body.startDate ?? project.startDate,
          });

          log(
            pid,
            "Project",
            "Updated project settings"
          );

          return ok(projectDto(project));
        }

        if (method === "delete") {
          if (
            !sameId(project.ownerId, user.id)
          ) {
            fail(
              403,
              "Only the project owner can delete this project."
            );
          }

          project.archived = true;

          return ok({
            message: "Project deleted successfully",
          });
        }
      }

      /* ================= TEAM MEMBERS ================= */

      if (rest === "/members") {
        if (method === "get") {
          return ok(
            s.members
              .filter(
                (member) =>
                  member.projectId === pid &&
                  member.active
              )
              .map(memberDto)
          );
        }

        if (method === "post") {
          requireOwner(pid);
          const account = registeredAccount(body.email);
          const email = account.email;
          const name = account.fullName;
          const previous = s.members.find(m => sameId(m.projectId, pid) && sameId(m.userId, account.id));
          if (previous?.active) fail(400, "This user is already a project member.");
          if (s.members.some(m => sameId(m.projectId, pid) && m.active && !m.userId && m.email?.toLowerCase() === email.toLowerCase())) fail(400, "Link the existing legacy membership first.");
          if (previous) {
            Object.assign(previous, {active: true, name, email, role: body.role || previous.role, responsibilities: body.responsibilities ?? previous.responsibilities});
            return ok(memberDto(previous), 201);
          }
          const member = {
            id: id(),
            projectId: pid,
            userId: account?.id ?? null,
            name,
            email: account?.email || email,
            role: body.role || "Member",
            responsibilities:
              body.responsibilities || "",
            active: true,
          };

          s.members.push(member);

          log(
            pid,
            "Member",
            `Added member "${member.name}"`
          );

          return ok(memberDto(member), 201);
        }
      }

      if (
        (m = rest.match(
          /^\/members\/(\d+)$/
        ))
      ) {
        const member = s.members.find(
          (x) =>
            sameId(x.id, m[1]) &&
            x.projectId === pid &&
            x.active
        );

        if (!member) {
          fail(404, "Member not found.");
        }

        if (method === "put") {
          requireOwner(pid);
          if (body.email != null) {
            const account = registeredAccount(body.email);
            if (member.userId != null && !sameId(member.userId, account.id)) fail(400, "A registered membership cannot be transferred to another account.");
            if (s.members.some(m => sameId(m.projectId, pid) && !sameId(m.id, member.id) && sameId(m.userId, account.id))) fail(400, "This user is already a project member.");
            Object.assign(member, {userId: account.id, name: account.fullName, email: account.email});
          }
          if (!member.userId && body.name != null) member.name = body.name;
          member.role = body.role ?? member.role;
          member.responsibilities = body.responsibilities ?? member.responsibilities;

          return ok(memberDto(member));
        }

        if (method === "delete") {
          requireOwner(pid);
          if (
            sameId(
              member.userId,
              project.ownerId
            )
          ) {
            fail(
              400,
              "The project owner cannot be removed."
            );
          }

          if (s.tasks.some(t => sameId(t.projectId, pid) && !t.archived && t.status !== "Done" && sameId(t.assigneeId, member.id)) || s.components.some(c => sameId(c.projectId, pid) && !c.archived && sameId(c.ownerId, member.id))) fail(400, "Reassign unfinished tasks and owned sections before removing this member.");
          member.active = false;

          return ok({
            message: "Member removed successfully",
          });
        }
      }

      /* ================= COMPONENTS ================= */

      if (rest === "/components") {
        if (method === "get") {
          return ok(
            s.components
              .filter(
                (c) =>
                  c.projectId === pid &&
                  !c.archived
              )
              .map(componentDto)
          );
        }

        if (method === "post") {
          const name = required(
            body.name,
            "Component name"
          );

          if (!body.dueDate) {
            fail(
              400,
              "dueDate must not be null"
            );
          }

          if (body.status && body.status !== "Pending") {
            fail(400, "New sections must start as Pending.");
          }

          const component = {
            id: id(),
            projectId: pid,
            name,
            description:
              body.description || null,
            type: body.type || "Other",
            status: "Pending",
            dueDate: body.dueDate,
            progress: 0,
            ownerId: validateAssignee(
              pid,
              body.ownerId ?? (isOwner(pid) ? null : ownMember(pid)?.id)
            ),
            archived: false,
            createdAt: now(),
          };

          s.components.push(component);

          log(
            pid,
            "Component",
            `Added component "${component.name}"`,
            {
              componentId: component.id,
            }
          );

          return ok(
            componentDto(component),
            201
          );
        }
      }

      if (
        (m = rest.match(
          /^\/components\/(\d+)(\/status)?$/
        ))
      ) {
        const component = findComponent(
          pid,
          m[1]
        );

        if (
          m[2] &&
          method === "patch"
        ) {
          const before = component.status;
          const after = body.status;

          if (!after) {
            fail(400, "A review status is required.");
          }

          if (
            before !== after &&
            (
              after === "Submitted" ||
              after === "Resubmitted"
            )
          ) {
            fail(400, "Use the formal submission form.");
          }

          const allowed =
            before === "Submitted" ||
            before === "Resubmitted"
              ? ["Under Review", "For Revision", "Approved"]
              : before === "Under Review"
                ? ["For Revision", "Approved"]
                : [];

          if (
            before !== after &&
            !allowed.includes(after)
          ) {
            fail(400, "Invalid review transition.");
          }

          const isAdviser =
            String(user.role || "").toLowerCase() === "adviser";

          const hasRegisteredAdviser = s.members.some(
            member =>
              sameId(member.projectId, pid) &&
              member.active !== false &&
              member.userId != null &&
              s.accounts.some(
                account =>
                  sameId(account.id, member.userId) &&
                  String(account.role || "").toLowerCase() === "adviser"
              )
          );

          let reviewSource;

          if (isAdviser && !isOwner(pid)) {
            reviewSource = "REGISTERED_ADVISER";
          } else if (
            isOwner(pid) &&
            !isAdviser &&
            !hasRegisteredAdviser
          ) {
            reviewSource = "EXTERNAL_ADVISER";
          } else {
            fail(403, "You are not authorized to review submissions.");
          }



          const latest = s.submissions
            .filter(
              item =>
                sameId(item.projectId, pid) &&
                sameId(item.componentId, component.id)
            )
            .sort((a, b) => b.version - a.version)[0];

          if (!latest) {
            fail(400, "No submission record exists.");
          }

          const expectedSubmissionId =
            body.expectedSubmissionId;

          if (
            !["string", "number"].includes(
              typeof expectedSubmissionId
            ) ||
            !/^[1-9]\d*$/.test(
              String(expectedSubmissionId)
            ) ||
            !Number.isSafeInteger(
              Number(expectedSubmissionId)
            )
          ) {
            fail(400, "Invalid expected submission ID.");
          }

          if (
            !sameId(expectedSubmissionId, latest.id)
          ) {
            fail(
              400,
              "This submission is no longer current. Refresh the workspace and review the latest submission before recording a decision."
            );
          }

          if (latest.status !== before) {
            fail(400, "Submission history requires reconciliation.");
          }



          const note = String(body.note || "").trim();

          const requestedReviewerName = String(
            body.reviewerName || ""
          ).trim();

          if (
            body.reviewerName != null &&
            String(body.reviewerName).length > 150
          ) {
            fail(400, "Reviewer name cannot exceed 150 characters.");
          }

          if (
            reviewSource === "EXTERNAL_ADVISER" &&
            !requestedReviewerName
          ) {
            fail(400, "Enter the external adviser name.");
          }

          const reviewerName =
            reviewSource === "REGISTERED_ADVISER"
              ? user.fullName
              : requestedReviewerName;

          if (
            reviewerName != null &&
            reviewerName.length > 150
          ) {
            fail(400, "Reviewer name cannot exceed 150 characters.");
          }

          if (
            !note &&
            (
              reviewSource === "EXTERNAL_ADVISER" ||
              after === "For Revision"
            )
          ) {
            fail(400, "Review notes are required.");
          }

          if (note.length > 1000) {
            fail(400, "Review notes exceed 1000 characters.");
          }

          if (
            !["Under Review", "For Revision", "Approved"]
              .includes(after)
          ) {
            fail(400, "Select a valid review decision.");
          }

          // Repeated valid decisions must not
          // duplicate feedback or history.
          if (before === after) {
            return ok(componentDto(component));
          }

          if (
            after === "Approved" &&
            componentStats(component).openTaskCount > 0
          ) {
            fail(400, "Complete all unfinished tasks before approval.");
          }

          Object.assign(latest, {
            status: after,
            reviewedById: user.id,
            reviewedBy: user.fullName,
            reviewerName,
            reviewSource,
            reviewNotes: note,
            reviewedAt: now(),
          });

          component.status = after;

          if (after === "For Revision") {
            const existingFeedback = s.feedback.find(
              (item) =>
                sameId(item.projectId, pid) &&
                sameId(item.sourceSubmissionId, latest.id)
            );

            if (!existingFeedback) {
              const feedback = {
                id: id(),

                projectId: pid,

                componentId: component.id,

                sourceSubmissionId: latest.id,

                type: "Feedback",

                text: note,

                givenBy: reviewerName,

                receivedOn: today(),

                status: "Open",

                version: 1,

                previousFeedbackId: null,

                clarifiesFeedbackId: null,

                recordedBy: user.fullName,

                recordedByUserId: user.id,

                recordedByRole: user.role || "student",

                createdAt: now(),

                resolvedAt: null,
              };

              s.feedback.push(feedback);

              log(
                pid,
                "Feedback",
                `Revision feedback recorded for submission version ${latest.version}: ${note}`,
                {
                  componentId: component.id,
                  feedbackId: feedback.id,
                }
              );
            }
          }

          const reviewAttribution =
            reviewSource === "REGISTERED_ADVISER"
              ? `Registered adviser decision by ${user.fullName}`
              : `External adviser decision recorded by ${user.fullName}${
                  reviewerName
                    ? `. External reviewer: ${reviewerName}`
                    : ""
                }`;

          log(
            pid,
            "Status Change",
            `"${component.name}" changed from ${before} to ${component.status} (submission version ${latest.version}). ${reviewAttribution}${
              note ? `. Note: ${note}` : ""
            }`,
            {
              componentId: component.id,
              oldValue: before,
              newValue: component.status,
            }
          );

          return ok(componentDto(component));
        }

        if (!m[2] && method === "get") {
          return ok(componentDto(component));
        }

        if (!m[2] && method === "put") {
          if (body.status != null && body.status !== component.status) {
            fail(400, "Use the formal submission and review workflow.");
          }

          if (body.ownerId !== undefined && !sameId(body.ownerId, component.ownerId)) requireOwner(pid);
          Object.assign(component, {
            name: required(
              body.name,
              "Component name"
            ),

            description:
              body.description ??
              component.description,

            dueDate:
              body.dueDate ??
              component.dueDate,



            type:
              body.type ??
              component.type,

            ownerId:
              body.ownerId === undefined || sameId(body.ownerId, component.ownerId)
                ? component.ownerId
                : validateAssignee(
                    pid,
                    body.ownerId
                  ),
          });

          return ok(componentDto(component));
        }

        if (!m[2] && method === "delete") {
          requireOwner(pid);
          component.archived = true;

          return ok({
            message:
              "Component deleted successfully",
          });
        }
      }

      /* ================= FEEDBACK ================= */

      if (rest === "/feedback") {
        if (method === "get") {
          return ok(
            s.feedback
              .filter(
                (f) =>
                  f.projectId === pid &&
                  (
                    params.includeSuperseded ||
                    f.status !== "Superseded"
                  )
              )
              .map(feedbackDto)
          );
        }

        if (method === "post") {
          const component = findComponent(
            pid,
            body.componentId
          );

          if (body.clarifiesFeedbackId != null) {
            const original = s.feedback.find(
              (item) =>
                sameId(item.id, body.clarifiesFeedbackId) &&
                sameId(item.projectId, pid) &&
                sameId(item.componentId, component.id)
            );

            if (!original) {
              fail(
                400,
                "The clarification must belong to feedback in the same section."
              );
            }
          }

          const feedback = {
            id: id(),
            projectId: pid,
            componentId: component.id,

            type: /clar/i.test(
              body.type || ""
            )
              ? "Clarification"
              : "Feedback",

            text: required(
              body.text,
              "Feedback"
            ),

            givenBy:
              body.givenBy || project.adviser,

            receivedOn:
              body.receivedOn || today(),

            status: "Open",

            version: 1,

            previousFeedbackId: null,

            sourceSubmissionId: null,

            clarifiesFeedbackId:
              body.clarifiesFeedbackId ?? null,

            recordedBy: user.fullName,
            recordedByUserId: user.id,
            recordedByRole: user.role || "student",

            createdAt: now(),

            resolvedAt: null,
          };

          s.feedback.push(feedback);

          log(
            pid,
            "Feedback",
            `Feedback recorded: ${feedback.text}`,
            {
              componentId: feedback.componentId,
              feedbackId: feedback.id,
            }
          );

          return ok(feedbackDto(feedback), 201);
        }
      }

      if (
        (m = rest.match(
          /^\/feedback\/(\d+)\/(revise|status|replies|tasks)$/
        ))
      ) {
        const feedback = s.feedback.find(
          (f) =>
            sameId(f.id, m[1]) &&
            f.projectId === pid
        );

        if (!feedback) {
          fail(
            404,
            "Feedback not found in this project."
          );
        }

        const action = m[2];

        const lifecycleContext = {
          feedback,
          feedbackAll: s.feedback,
          components: s.components,
          tasks: activeProjectTasks(pid),
          projectId: pid,
        };

        if (
          (action === "revise" && method === "post") ||
          (action === "replies" && method === "post")
        ) {
          const validation =
            validateFeedbackEdit(lifecycleContext);

          if (validation) {
            fail(400, validation);
          }
        }

        if (
          action === "revise" &&
          method === "post"
        ) {
          const clarification =
            String(feedback.type || "").toLowerCase() ===
            "clarification";

          const official =
            String(feedback.recordedByRole || "")
              .toLowerCase() === "adviser";

          const instructor =
            String(user.role || "").toLowerCase() ===
            "adviser";

          const sameAuthor =
            feedback.recordedByUserId != null &&
            String(feedback.recordedByUserId) ===
            String(user.id);

          if (
            (official || clarification) &&
            !sameAuthor
          ) {
            fail(
              403,
              "Only the original author can revise this record."
            );
          }

          if (instructor && clarification) {
            fail(
              403,
              "Respond to clarification questions using replies."
            );
          }

          if (
            feedback.status === "Superseded"
          ) {
            fail(
              400,
              "This feedback was already replaced by a newer version. Revise the latest version."
            );
          }

          const content = String(
            required(body.text, "New instructions")
          ).trim();

          if (!content) {
            fail(400, "Enter the updated instructions.");
          }

          if (content === String(feedback.text || "").trim()) {
            fail(
              400,
              "The new instructions must differ from the previous version."
            );
          }

          const next = {
            ...feedback,
            id: id(),

            text: content,

            status: "Open",

            version: feedback.version + 1,

            previousFeedbackId: feedback.id,

            recordedBy: user.fullName,
            recordedByUserId: user.id,
            recordedByRole: user.role || "student",

            givenBy:
              instructor || clarification
                ? user.fullName
                : body.givenBy || feedback.givenBy,

            receivedOn: today(),

            createdAt: now(),

            resolvedAt: null,
          };

          feedback.status = "Superseded";

          s.feedback.push(next);

          log(
            pid,
            "Feedback",
            `Instructions changed (version ${feedback.version} → ${next.version})`,
            {
              componentId: feedback.componentId,
              feedbackId: next.id,
            }
          );

          return ok(
            {
              feedback: feedbackDto(next),
              tasks: [],
              replies: [],
              versions: [],
            },
            201
          );
        }

        if (
          action === "status" &&
          method === "patch"
        ) {
          const validation = validateFeedbackStatus({
            ...lifecycleContext,
            status: body.status,
          });

          if (validation) {
            fail(400, validation);
          }

          const previousStatus = feedback.status;

          if (previousStatus !== body.status) {
            feedback.status = body.status;

            feedback.resolvedAt =
              body.status === "Resolved"
                ? now()
                : null;

            log(
              pid,
              "Feedback",
              `Feedback status changed to ${feedback.status}`,
              {
                componentId: feedback.componentId,
                feedbackId: feedback.id,
                oldValue: previousStatus,
                newValue: feedback.status,
              }
            );
          }

          return ok(feedbackDto(feedback));
        }

        if (
          action === "replies" &&
          method === "post"
        ) {
          const reply = {
            id: id(),
            feedbackId: feedback.id,
            author: user.fullName,
            text: required(body.text, "Reply"),
            createdAt: now(),
          };

          s.replies.push(reply);

          return ok(reply, 201);
        }

        if (
          action === "tasks" &&
          method === "post"
        ) {
          if (
            feedback.status === "Superseded"
          ) {
            fail(
              400,
              "That feedback was replaced by a newer version. Link the task to the latest version."
            );
          }

          return ok(
            createTask(
              pid,
              body,
              feedback
            ),
            201
          );
        }
      }

      /* ================= NEXT ACTIONS ================= */

      if (rest === "/tasks") {
        if (method === "get") {
          let tasks = activeProjectTasks(pid);

          if (
            params.mine === true ||
            params.mine === "true"
          ) {
            const member = s.members.find(
              (m) =>
                m.projectId === pid &&
                m.active &&
                sameId(m.userId, user.id)
            );

            tasks = tasks.filter(
              (t) =>
                member &&
                t.assigneeId === member.id
            );
          }

          return ok(tasks.map(taskDto));
        }

        if (method === "post") {
          return ok(
            createTask(pid, body),
            201
          );
        }
      }

      if (
        (m = rest.match(
          /^\/tasks\/(\d+)(\/status)?$/
        ))
      ) {
        const task = s.tasks.find(
          (t) =>
            sameId(t.id, m[1]) &&
            t.projectId === pid &&
            !t.archived
        );

        if (!task) {
          fail(
            404,
            "Task not found in this project."
          );
        }

        if (
          m[2] &&
          method === "patch"
        ) {
          requireTaskUpdate(task);
          const previousStatus = task.status;

          validateTaskStatusChange(
            task,
            body.status
          );

          const latestFeedback = feedbackToReopen(
            task,
            body.status
          );

          if (previousStatus !== body.status) {
            task.status = body.status;

            task.completedAt =
              task.status === "Done"
                ? now()
                : null;

            log(
              pid,
              "Status Change",
              `Task "${task.title}" changed from ${previousStatus} to ${task.status}`,
              {
                taskId: task.id,
                componentId: task.componentId,
                feedbackId: task.feedbackId,
                oldValue: previousStatus,
                newValue: task.status,
              }
            );
          }

          reopenLinkedFeedback(task, latestFeedback);

          return ok(taskDto(task));
        }

        if (!m[2] && method === "put") {
          requireTaskUpdate(task);
          if (body.componentId != null && !sameId(body.componentId, task.componentId)) fail(400, "Task section cannot be changed.");
          if (body.feedbackId != null && !sameId(body.feedbackId, task.feedbackId)) fail(400, "Task feedback cannot be changed.");
          findComponent(
            pid,
            task.componentId
          );

          const title = body.title ?? task.title;
          const description = body.description ?? task.description;

          const draftError = validateTaskDraft({
            tasks: s.tasks,
            projectId: pid,
            componentId: task.componentId,
            title,
            description,
            excludeTaskId: task.id,
            previousTitle: task.title,
          });

          if (draftError) fail(400, draftError);

          Object.assign(task, {
            title: title.trim(),

            description:
              body.description ??
              task.description,

            priority:
              body.priority ?? task.priority,


            dueDate:
              body.dueDate === undefined
                ? task.dueDate
                : body.dueDate,

            assigneeId:
              body.assigneeId === undefined || sameId(body.assigneeId, task.assigneeId)
                ? task.assigneeId
                : validateAssignee(
                    pid,
                    body.assigneeId
                  ),
          });

          return ok(taskDto(task));
        }

        if (!m[2] && method === "delete") {
          requireOwner(pid);

          validateTaskArchive(task);

          task.archived = true;

          log(
            pid,
            "Task",
            `Removed (archived) task "${task.title}"`,
            {
              componentId: task.componentId,
              feedbackId: task.feedbackId,
              taskId: task.id,
            }
          );

          return ok({
            message: "Task deleted successfully",
          });
        }
      }

      /* ================= REVISION HISTORY ================= */

      if (
        rest === "/history" &&
        method === "get"
      ) {
        let history = s.history.filter(
          (h) => h.projectId === pid
        );

        if (params.type) {
          history = history.filter(
            (h) => h.type === params.type
          );
        }

        return ok(history);
      }

      if (
        rest === "/revisions" &&
        method === "post"
      ) {
        const validation = validateRevision({
          projectId: pid,
          componentId: body.componentId,
          feedbackId: body.feedbackId,
          taskId: body.taskId,
          feedbackAll: s.feedback,
          tasks: s.tasks,
          components: s.components,
          summary: body.summary,
        });

        if (validation) {
          fail(400, validation);
        }

        const task = body.taskId == null
          ? null
          : s.tasks.find(
              (item) => sameId(item.id, body.taskId)
            );

        const feedbackId =
          body.feedbackId ??
          task?.feedbackId ??
          null;

        const feedback = feedbackId == null
          ? null
          : s.feedback.find(
              (item) => sameId(item.id, feedbackId)
            );

        const componentId =
          body.componentId ??
          task?.componentId ??
          feedback?.componentId;

        const component = findComponent(
          pid,
          componentId
        );

        const summary = required(
          body.summary,
          "Revision summary"
        );

        const entry = log(
          pid,
          "Revision",
          `Revision on "${component.name}": ${summary}`,
          {
            componentId: component.id,
            feedbackId: feedback?.id ?? null,
            taskId: task?.id ?? null,
          }
        );

        return ok(entry, 201);
      }

      /* ================= SUBMISSIONS ================= */

      if (
        rest === "/submissions" &&
        method === "get"
      ) {
        return ok(
          s.submissions.filter(
            (x) => x.projectId === pid
          )
        );
      }

      if (
        (m = rest.match(
          /^\/components\/(\d+)\/submissions$/
        ))
      ) {
        const component = findComponent(
          pid,
          m[1]
        );

        if (method === "get") {
          return ok(
            s.submissions.filter(
              (x) =>
                x.projectId === pid &&
                x.componentId === component.id
            )
          );
        }

        if (method === "post") {
          if (String(user.role || "").toLowerCase() === "adviser") {
            fail(403, "Advisers cannot submit student work.");
          }

          const previousStatus = component.status;

          if (
            previousStatus !== "Pending" &&
            previousStatus !== "For Revision"
          ) {
            fail(
              400,
              "This section is not eligible for submission."
            );
          }

          if (
            previousStatus === "For Revision" &&
            componentStats(component).openTaskCount > 0
          ) {
            fail(
              400,
              "Complete all unfinished tasks before resubmitting."
            );
          }

          const nextStatus =
            previousStatus === "For Revision"
              ? "Resubmitted"
              : "Submitted";

          const reference = required(
            body.reference,
            "Submission reference"
          );

          const previousVersions =
            s.submissions.filter(
              (x) =>
                x.projectId === pid &&
                x.componentId === component.id
            );

          const latest = [...previousVersions]
            .sort((a, b) => b.version - a.version)[0];

          if (previousStatus === "Pending" && latest) {
            fail(400, "Existing submission history requires reconciliation.");
          }

          if (
            previousStatus === "For Revision" &&
            (!latest || latest.status !== "For Revision")
          ) {
            fail(400, "Previous submission history is inconsistent.");
          }

          if (previousStatus === "For Revision" && !s.tasks.some(task => !task.archived && sameId(task.componentId, component.id) && s.feedback.some(item => sameId(item.id, task.feedbackId) && sameId(item.sourceSubmissionId, latest.id)))) {
            fail(400, "Create at least one task from the latest submission feedback before resubmitting.");
          }
          try {
            const url = new URL(reference);
            if (!/^https?:\/\//i.test(reference) || !url.hostname || url.username || url.password || /\s/.test(reference)) throw new Error();
          } catch { fail(400, "Enter a valid HTTP or HTTPS document link."); }
          const notes = String(body.notes || "").trim();

          if (reference.length > 500 || notes.length > 2000) {
            fail(400, "Submission reference or notes exceed the allowed length.");
          }

          const submission = {
            id: id(),
            projectId: pid,
            componentId: component.id,
            reference,
            notes,
            version: Math.max(
              0,
              ...previousVersions.map(
                item => Number(item.version) || 0
              )
            ) + 1,
            status: nextStatus,
            submittedById: user.id,
            submittedBy: user.fullName,
            submittedAt: now(),
            reviewedById: null,
            reviewedBy: null,
            reviewerName: null,
            reviewSource: null,
            reviewNotes: null,
            reviewedAt: null,
          };

          s.submissions.push(submission);

          component.status = nextStatus;

          log(
            pid,
            "Status Change",
            `Submitted "${component.name}"`,
            {
              componentId: component.id,
              oldValue: previousStatus,
              newValue: nextStatus,
            }
          );

          return ok(submission, 201);
        }
      }
    }

    /* ================= UNKNOWN ROUTE ================= */

    fail(
      404,
      `fake server has no route for ${method.toUpperCase()} ${url}`
    );
  }

  /* =====================================================
     AXIOS MOCK ADAPTER
     ===================================================== */

  const adapter = async (config) => {
    try {
      const method = String(
        config.method || "get"
      ).toLowerCase();

      s.requests.push({
        method,
        url: config.url,
        headers: {
          ...config.headers,
        },
      });

      const requiresCsrf = ![
        "get",
        "head",
        "options",
      ].includes(method);

      if (requiresCsrf) {
        const requestToken =
          typeof config.headers?.get === "function"
            ? config.headers.get("X-CSRF-TOKEN")
            : config.headers?.["X-CSRF-TOKEN"];

        if (requestToken !== token) {
          fail(
            403,
            "Invalid CSRF token."
          );
        }
      }

      if (
        s.failNext &&
        config.url !== "/auth/csrf"
      ) {
        const failure = s.failNext;

        s.failNext = null;

        fail(
          failure.status,
          failure.error
        );
      }

      const body =
        typeof config.data === "string"
          ? JSON.parse(config.data)
          : config.data || {};

      const response = route(
        method,
        config.url,
        body,
        config.params || {}
      );

      return {
        ...response,

        // Prevent components from accidentally mutating
        // the fake server's internal records.
        data:
          response.data instanceof Blob || response.data == null
            ? response.data
            : JSON.parse(
                JSON.stringify(response.data)
              ),

        statusText: "OK",
        headers: {},
        config,
      };
    } catch (error) {
      error.config = config;

      throw error;
    }
  };

  api.defaults.adapter = adapter;

  csrfClient.defaults.adapter = adapter;

  return s;
}