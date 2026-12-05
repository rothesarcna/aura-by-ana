
import {
  seedProjects,
  seedWorkspaces,
  seedNotifications,
} from "../data/mockData";

export const TEST_USER = {
  id: 7,
  fullName: "Ana Reyes",
  studentId: "2023-0001",
  email: "ana@x.ph",
  course: "BSIT",
  role: "student",
};

export const TEST_PASSWORD = "test12345";

export const TEST_PROJECT_ID = 101;

export const TEST_NEW_MEMBER = {
  id: 900,
  fullName: "Zed Ocampo",
  studentId: "2023-0900",
  email: "zed.ocampo@example.com",
  course: "BSIT",
  role: "student",
};

export const TEST_OUTSIDER = {
  id: 901,
  fullName: "External Student",
  studentId: "2023-0901",
  email: "outsider@example.com",
  course: "BSIT",
  role: "student",
};

/* ==========================================
   REGISTERED ACCOUNT FIXTURES
========================================== */

function accountRecord(user) {
  return {
    ...user,
    password: TEST_PASSWORD,
    passwordChangedAt: null,
  };
}

function normalizeEmail(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function normalizeName(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function emailFromName(name, id) {
  const slug = normalizeName(name)
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "");

  return `${slug || "member"}.${id}@example.com`;
}

function normalizeResponsibilities(value) {
  const entries = Array.isArray(value)
    ? value
    : String(value || "").split(/\r?\n/);

  return [
    ...new Set(
      entries
        .map((entry) => String(entry).trim())
        .filter(Boolean)
    ),
  ].join("\n");
}

/* ==========================================
   MAIN FIXTURE FACTORY
========================================== */

export function createTestFixtures() {
  const workspaces = seedWorkspaces();

  const fixtures = {
    projects: [],
    components: [],
    members: [],
    feedback: [],
    replies: [],
    tasks: [],
    history: [],
    notifications: [],
    submissions: [],
    files: [],

    /*
     * Accounts available for membership tests.
     *
     * TEST_USER is added separately by
     * installFakeServer().
     */
    accounts: [
      accountRecord(TEST_NEW_MEMBER),
      accountRecord(TEST_OUTSIDER),
    ],
  };

  let sequence = 1000;
  let accountSequence = 100;

  const nextId = () => ++sequence;

  const date = "2026-11-01T08:00:00Z";

  const projectIds = new Map();

  const accountsByName = new Map([
    [
      normalizeName(TEST_USER.fullName),
      TEST_USER,
    ],
    [
      normalizeName(TEST_NEW_MEMBER.fullName),
      TEST_NEW_MEMBER,
    ],
    [
      normalizeName(TEST_OUTSIDER.fullName),
      TEST_OUTSIDER,
    ],
  ]);

  const accountsByEmail = new Map([
    [
      normalizeEmail(TEST_USER.email),
      TEST_USER,
    ],
    [
      normalizeEmail(TEST_NEW_MEMBER.email),
      TEST_NEW_MEMBER,
    ],
    [
      normalizeEmail(TEST_OUTSIDER.email),
      TEST_OUTSIDER,
    ],
  ]);

  /* ========================================
     REGISTERED MEMBER ACCOUNT RESOLUTION
  ======================================== */

  const resolveAccount = (member) => {
    const name = String(
      member.name || "Project Member"
    ).trim();

    const nameKey = normalizeName(name);

    const emailKey = normalizeEmail(
      member.email
    );

    if (
      nameKey ===
      normalizeName(TEST_USER.fullName)
    ) {
      return TEST_USER;
    }

    if (
      emailKey &&
      accountsByEmail.has(emailKey)
    ) {
      return accountsByEmail.get(emailKey);
    }

    if (accountsByName.has(nameKey)) {
      return accountsByName.get(nameKey);
    }

    const userId = ++accountSequence;

    const account = {
      id: userId,
      fullName: name,
      studentId: `2023-${String(userId).padStart(4, "0")}`,
      email:
        emailKey ||
        emailFromName(name, userId),
      course: "BSIT",
      role: "student",
    };

    accountsByName.set(
      nameKey,
      account
    );

    accountsByEmail.set(
      normalizeEmail(account.email),
      account
    );

    fixtures.accounts.push(
      accountRecord(account)
    );

    return account;
  };

  /* ========================================
     PROJECT WORKSPACES
  ======================================== */

  seedProjects.forEach((project, index) => {
    const projectId =
      TEST_PROJECT_ID + index;

    projectIds.set(
      project.id,
      projectId
    );

    const workspace =
      workspaces[project.id];

    if (!workspace) return;

    const memberIds = new Map();
    const componentIds = new Map();
    const feedbackIds = new Map();

    /* ======================================
       PROJECT
    ====================================== */

    fixtures.projects.push({
      id: projectId,
      title: project.title,
      type: "Capstone",
      adviser: project.professor || "",
      description: project.description || "",
      semester: project.semester || "",
      subjectSection:
        project.subjectSection || "",
      deadline: project.deadline || null,
      startDate: "2026-08-01",
      status: project.status || "Pending",
      ownerId: TEST_USER.id,
      archived: false,
      createdAt: date,
    });

    /* ======================================
       REGISTERED PROJECT MEMBERS
    ====================================== */

    for (const member of workspace.members || []) {
      const account =
        resolveAccount(member);

      const existingMembership =
        fixtures.members.find(
          (item) =>
            item.projectId === projectId &&
            item.userId === account.id &&
            item.active
        );

      if (existingMembership) {
        memberIds.set(
          member.id,
          existingMembership.id
        );

        continue;
      }

      const memberId = nextId();

      memberIds.set(
        member.id,
        memberId
      );

      const isOwner =
        account.id === TEST_USER.id;

      fixtures.members.push({
        id: memberId,
        projectId,
        userId: account.id,
        name: account.fullName,
        email: account.email,
        role: isOwner
          ? "Team Leader"
          : member.role || "Member",

        responsibilities:
          normalizeResponsibilities(
            member.responsibilities
          ),

        registered: true,
        active: true,
        owner: isOwner,
        createdAt: date,
      });
    }

    /* ======================================
       ENSURE PROJECT OWNER MEMBERSHIP
    ====================================== */

    if (
      !fixtures.members.some(
        (member) =>
          member.projectId === projectId &&
          member.userId === TEST_USER.id
      )
    ) {
      fixtures.members.push({
        id: nextId(),
        projectId,
        userId: TEST_USER.id,
        name: TEST_USER.fullName,
        email: TEST_USER.email,
        role: "Team Leader",
        responsibilities: "",
        registered: true,
        active: true,
        owner: true,
        createdAt: date,
      });
    }

    /* ======================================
       PROJECT COMPONENTS
    ====================================== */

    for (
      const component of
      workspace.components || []
    ) {
      const componentId = nextId();

      componentIds.set(
        component.id,
        componentId
      );

      fixtures.components.push({
        id: componentId,
        projectId,
        name: component.name,

        description:
          component.description || "",

        type: component.name.startsWith(
          "Chapter"
        )
          ? "Chapter"
          : "Other",

        status:
          component.status || "Pending",

        progress:
          component.progress || 0,

        dueDate:
          component.due || null,

        ownerId:
          memberIds.get(component.owner) ??
          null,

        archived: false,
        createdAt: date,
      });
    }

    /* ======================================
       FEEDBACK RECORDS
    ====================================== */

    for (
      const feedback of
      workspace.feedback || []
    ) {
      const feedbackId = nextId();

      feedbackIds.set(
        feedback.id,
        feedbackId
      );

      fixtures.feedback.push({
        id: feedbackId,
        projectId,

        componentId:
          componentIds.get(
            feedback.componentId
          ) ?? null,

        type:
          feedback.type === "clarification"
            ? "Clarification"
            : "Feedback",

        text: feedback.text,

        givenBy:
          feedback.author || "",

        receivedOn:
          feedback.date?.slice(0, 10),

        status:
          feedback.status || "Open",

        version: 1,
        previousFeedbackId: null,

        recordedBy:
          TEST_USER.fullName,

        recordedByUserId: TEST_USER.id,
        recordedByRole: TEST_USER.role || "student",

        createdAt:
          feedback.date || date,

        resolvedAt:
          feedback.status === "Resolved"
            ? feedback.date
            : null,
      });

      /* FEEDBACK REPLIES */

      for (
        const reply of
        feedback.replies || []
      ) {
        fixtures.replies.push({
          id: nextId(),
          feedbackId,
          author: reply.author,
          text: reply.text,
          createdAt:
            reply.date || date,
        });
      }
    }

    /* ======================================
       NEXT ACTION TASKS
    ====================================== */

    for (
      const task of
      workspace.tasks || []
    ) {
      fixtures.tasks.push({
        id: nextId(),
        projectId,

        componentId:
          componentIds.get(
            task.componentId
          ) ?? null,

        feedbackId:
          feedbackIds.get(
            task.feedbackId
          ) ?? null,

        assigneeId:
          memberIds.get(
            task.assignee
          ) ?? null,

        title: task.title,

        description:
          task.description || "",

        priority:
          task.priority || "Medium",

        status:
          task.status || "To Do",

        dueDate:
          task.due || null,

        completedAt:
          task.status === "Done"
            ? date
            : null,

        archived: false,
        createdAt: date,
      });
    }

    /* ======================================
       COMPONENT-LINKED REVISION TASKS
    ====================================== */

    for (
      const revision of
      workspace.revisions || []
    ) {
      const componentId =
        componentIds.get(
          revision.componentId
        );

      if (!componentId) continue;

      for (
        const task of
        revision.tasks || []
      ) {
        const exists =
          fixtures.tasks.some(
            (existing) =>
              existing.projectId === projectId &&
              existing.componentId === componentId &&
              existing.title === task.text
          );

        if (exists) continue;

        fixtures.tasks.push({
          id: nextId(),
          projectId,
          componentId,

          feedbackId: null,

          assigneeId:
            memberIds.get(
              task.assignee
            ) ?? null,

          title: task.text,

          description:
            task.description || "",

          priority:
            task.priority || "Medium",

          status:
            task.done
              ? "Done"
              : "To Do",

          dueDate:
            task.due || null,

          completedAt:
            task.done
              ? date
              : null,

          archived: false,
          createdAt: date,
        });
      }
    }

    /* ======================================
       REVISION AND ACTIVITY HISTORY
    ====================================== */

    for (
      const history of
      workspace.history || []
    ) {
      const typeMap = {
        revision: "Revision",
        feedback: "Feedback",
        submission: "Status Change",
        approval: "Status Change",
        change: "Change",
      };

      fixtures.history.push({
        id: nextId(),
        projectId,

        componentId:
          componentIds.get(
            history.componentId
          ) ?? null,

        feedbackId:
          feedbackIds.get(
            history.feedbackId
          ) ?? null,

        taskId: null,

        type:
          typeMap[history.type] ||
          "Change",

        message: history.message,

        actorId: TEST_USER.id,

        actorName:
          history.author ||
          TEST_USER.fullName,

        oldValue: null,

        newValue:
          history.type === "approval"
            ? "Approved"
            : history.type === "submission"
              ? "Submitted"
              : null,

        createdAt:
          history.date || date,
      });
    }
  });

  /* ========================================
     NOTIFICATIONS
  ======================================== */

  const notificationTypes = {
    feedback: "NEW_FEEDBACK",
    reminder: "TASK_DUE_SOON",
    deadline: "DEADLINE",
    approval: "STATUS_CHANGED",
    team: "TASK_ASSIGNED",
  };

  for (
    const notification of
    seedNotifications
  ) {
    fixtures.notifications.push({
      id: nextId(),

      projectId:
        projectIds.get(
          notification.projectId
        ) ?? null,

      projectTitle:
        notification.projectTitle || "",

      type:
        notificationTypes[
          notification.category
        ] || "TASK_ASSIGNED",

      message:
        notification.text,

      createdAt:
        notification.date || date,

      read:
        Boolean(notification.read),
    });
  }

  /* ========================================
     DYNAMIC MEMBER STATISTICS
  ======================================== */

  const today = new Date()
    .toISOString()
    .slice(0, 10);

  for (const member of fixtures.members) {
    const assignedTasks =
      fixtures.tasks.filter(
        (task) =>
          task.projectId === member.projectId &&
          task.assigneeId === member.id &&
          !task.archived
      );

    const completedTasks =
      assignedTasks.filter(
        (task) =>
          task.status === "Done"
      );

    const openTasks =
      assignedTasks.filter(
        (task) =>
          task.status !== "Done"
      );

    const overdueTasks =
      openTasks.filter(
        (task) =>
          task.dueDate &&
          task.dueDate < today
      );

    const ownedComponents =
      fixtures.components.filter(
        (component) =>
          component.projectId === member.projectId &&
          component.ownerId === member.id &&
          !component.archived
      );

    member.assignedTaskCount =
      assignedTasks.length;

    member.completedTaskCount =
      completedTasks.length;

    member.openTaskCount =
      openTasks.length;

    member.overdueTaskCount =
      overdueTasks.length;

    member.ownedComponentCount =
      ownedComponents.length;

    member.taskCompletionRate =
      assignedTasks.length
        ? Math.round(
            completedTasks.length /
            assignedTasks.length *
            100
          )
        : 0;
  }

  // Synthetic submission records for test fixtures only.

  for (const component of fixtures.components) {
    if (component.status === "Pending") continue;

    if (fixtures.submissions.some(
      item =>
        String(item.projectId) === String(component.projectId) &&
        String(item.componentId) === String(component.id)
    )) continue;

    const reviewed = [
      "Under Review",
      "For Revision",
      "Approved",
    ].includes(component.status);

    if (component.status === "Resubmitted") {
      fixtures.submissions.push({
        id: nextId(),
        projectId: component.projectId,
        componentId: component.id,
        reference: "https://example.com/test-submission-v1",
        notes: "Initial test submission",
        version: 1,
        status: "For Revision",
        submittedById: TEST_USER.id,
        submittedBy: TEST_USER.fullName,
        submittedAt: date,
        reviewedById: TEST_USER.id,
        reviewedBy: TEST_USER.fullName,
        reviewerName: null,
        reviewSource: "EXTERNAL_ADVISER",
        reviewNotes: "Seeded revision instructions",
        reviewedAt: date,
      });
    }

    fixtures.submissions.push({
      id: nextId(),
      projectId: component.projectId,
      componentId: component.id,
      reference: "https://example.com/test-submission",
      notes: "Seeded academic submission",
      version: component.status === "Resubmitted" ? 2 : 1,
      status: component.status,
      submittedById: TEST_USER.id,
      submittedBy: TEST_USER.fullName,
      submittedAt: date,
      reviewedById: reviewed ? TEST_USER.id : null,
      reviewedBy: reviewed ? TEST_USER.fullName : null,
      reviewerName: null,
      reviewSource: reviewed ? "EXTERNAL_ADVISER" : null,
      reviewNotes: reviewed
        ? "Seeded external adviser decision"
        : null,
      reviewedAt: reviewed ? date : null,
    });
  }

  return fixtures;
}
