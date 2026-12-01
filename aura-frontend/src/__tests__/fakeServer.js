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
                sum + componentStats(c).progress,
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

      status: body.status || "To Do",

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

    if (
      url === "/notifications" &&
      method === "get"
    ) {
      return ok(
        s.notifications.filter((n) => {
          const project = s.projects.find(
            (p) =>
              p.id === n.projectId &&
              !p.archived
          );

          return project
            ? canAccessProject(project)
            : false;
        })
      );
    }

    if (
      (m = url.match(
        /^\/notifications\/(\d+)\/read$/
      )) &&
      method === "patch"
    ) {
      const notification = s.notifications.find(
        (n) => sameId(n.id, m[1])
      );

      const project = s.projects.find(
        (p) =>
          p.id === notification?.projectId &&
          !p.archived
      );

      if (
        !notification ||
        !project ||
        !canAccessProject(project)
      ) {
        fail(404, "Notification not found.");
      }

      notification.read = true;

      return ok(notification);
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

          const component = {
            id: id(),
            projectId: pid,
            name,
            description:
              body.description || null,
            type: body.type || "Other",
            status: body.status || "Pending",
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

          if (
            body.status !== component.status &&
            (
              body.status === "Approved" ||
              body.status === "Resubmitted"
            ) &&
            componentStats(component).openTaskCount > 0
          ) {
            fail(
              400,
              "Complete all unfinished tasks before changing the section status."
            );
          }

          component.status = body.status;

          log(
            pid,
            "Status Change",
            `"${component.name}" changed from ${before} to ${component.status}`,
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

            clarifiesFeedbackId:
              body.clarifiesFeedbackId ?? null,

            recordedBy: user.fullName,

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

        if (
          action === "revise" &&
          method === "post"
        ) {
          if (
            feedback.status === "Superseded"
          ) {
            fail(
              400,
              "This feedback was already replaced by a newer version. Revise the latest version."
            );
          }

          const next = {
            ...feedback,
            id: id(),

            text: required(
              body.text,
              "New instructions"
            ),

            status: "Open",

            version: feedback.version + 1,

            previousFeedbackId: feedback.id,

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
          feedback.status = body.status;

          feedback.resolvedAt =
            body.status === "Resolved"
              ? now()
              : null;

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

          task.status = body.status;

          log(
            pid,
            "Task",
            `Task "${task.title}" changed to ${task.status}`,
            {
              taskId: task.id,
              componentId: task.componentId,
              feedbackId: task.feedbackId,
              oldValue: previousStatus,
              newValue: task.status,
            }
          );

          return ok(taskDto(task));
        }

        if (!m[2] && method === "put") {
          requireTaskUpdate(task);
          if (body.componentId != null && !sameId(body.componentId, task.componentId)) fail(400, "Task section cannot be changed.");
          if (body.feedbackId != null && !sameId(body.feedbackId, task.feedbackId)) fail(400, "Task feedback cannot be changed.");
          validateTaskStatusChange(
            task,
            body.status ?? task.status
          );

          Object.assign(task, {
            title: body.title ?? task.title,

            description:
              body.description ??
              task.description,

            priority:
              body.priority ?? task.priority,

            status:
              body.status ?? task.status,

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
        const feedback = s.feedback.find(
          (f) =>
            sameId(f.id, body.feedbackId) &&
            f.projectId === pid
        );

        const entry = log(
          pid,
          "Revision",
          `Revision: ${required(
            body.summary,
            "Revision summary"
          )}`,
          {
            feedbackId: feedback?.id ?? null,

            componentId:
              feedback?.componentId ??
              body.componentId ??
              null,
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

          const submission = {
            id: id(),
            projectId: pid,
            componentId: component.id,
            reference,
            notes: body.notes || "",
            version: previousVersions.length + 1,
            submittedBy: user.fullName,
            submittedAt: now(),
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
          response.data == null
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