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
  };

  let sequence = 1000;

  const nextId = () => ++sequence;

  const date = "2026-11-01T08:00:00Z";

  const projectIds = new Map();

  seedProjects.forEach((project, index) => {
    const projectId = TEST_PROJECT_ID + index;

    projectIds.set(project.id, projectId);

    const workspace = workspaces[project.id];

    if (!workspace) return;

    const memberIds = new Map();
    const componentIds = new Map();
    const feedbackIds = new Map();

    fixtures.projects.push({
      id: projectId,
      title: project.title,
      type: "Capstone",
      adviser: project.professor || "",
      description: project.description || "",
      semester: project.semester || "",
      subjectSection: project.subjectSection || "",
      deadline: project.deadline || null,
      startDate: "2026-08-01",
      status: project.status || "Pending",
      ownerId: TEST_USER.id,
      archived: false,
      createdAt: date,
    });

    /* ================= MEMBERS ================= */

    for (const member of workspace.members || []) {
      const memberId = nextId();

      memberIds.set(member.id, memberId);

      fixtures.members.push({
        id: memberId,
        projectId,
        userId:
          member.name === TEST_USER.fullName
            ? TEST_USER.id
            : null,
        name: member.name,
        email: member.email || "",
        role: member.role || "Member",
        responsibilities: (
          member.responsibilities || []
        ).join("\n"),
        active: true,
        createdAt: date,
      });
    }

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
        active: true,
        createdAt: date,
      });
    }

    /* ================= COMPONENTS ================= */

    for (const component of workspace.components || []) {
      const componentId = nextId();

      componentIds.set(component.id, componentId);

      fixtures.components.push({
        id: componentId,
        projectId,
        name: component.name,
        description: component.description || "",
        type: component.name.startsWith("Chapter")
          ? "Chapter"
          : "Other",
        status: component.status || "Pending",
        progress: component.progress || 0,
        dueDate: component.due || null,
        ownerId: memberIds.get(component.owner) ?? null,
        archived: false,
        createdAt: date,
      });
    }

    /* ================= FEEDBACK ================= */

    for (const feedback of workspace.feedback || []) {
      const feedbackId = nextId();

      feedbackIds.set(feedback.id, feedbackId);

      fixtures.feedback.push({
        id: feedbackId,
        projectId,
        componentId:
          componentIds.get(feedback.componentId) ?? null,
        type:
          feedback.type === "clarification"
            ? "Clarification"
            : "Feedback",
        text: feedback.text,
        givenBy: feedback.author || "",
        receivedOn: feedback.date?.slice(0, 10),
        status: feedback.status || "Open",
        version: 1,
        previousFeedbackId: null,
        recordedBy: TEST_USER.fullName,
        createdAt: feedback.date || date,
        resolvedAt:
          feedback.status === "Resolved"
            ? feedback.date
            : null,
      });

      for (const reply of feedback.replies || []) {
        fixtures.replies.push({
          id: nextId(),
          feedbackId,
          author: reply.author,
          text: reply.text,
          createdAt: reply.date || date,
        });
      }
    }

    /* ================= TASKS ================= */

    for (const task of workspace.tasks || []) {
      fixtures.tasks.push({
        id: nextId(),
        projectId,
        componentId:
          componentIds.get(task.componentId) ?? null,
        feedbackId:
          feedbackIds.get(task.feedbackId) ?? null,
        assigneeId:
          memberIds.get(task.assignee) ?? null,
        title: task.title,
        description: "",
        priority: "Medium",
        status: task.status || "To Do",
        dueDate: task.due || null,
        archived: false,
        createdAt: date,
      });
    }

    /* ============== REVISION TASKS ============== */

    for (const revision of workspace.revisions || []) {
      const componentId = componentIds.get(
        revision.componentId
      );

      if (!componentId) continue;

      for (const task of revision.tasks || []) {
        const exists = fixtures.tasks.some(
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
          assigneeId: null,
          title: task.text,
          description: "",
          priority: "Medium",
          status: task.done ? "Done" : "To Do",
          dueDate: null,
          archived: false,
          createdAt: date,
        });
      }
    }

    /* ================= HISTORY ================= */

    for (const history of workspace.history || []) {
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
          componentIds.get(history.componentId) ?? null,
        feedbackId: null,
        taskId: null,
        type: typeMap[history.type] || "Change",
        message: history.message,
        actorId: TEST_USER.id,
        actorName: history.author || TEST_USER.fullName,
        oldValue: null,
        newValue:
          history.type === "approval"
            ? "Approved"
            : history.type === "submission"
              ? "Submitted"
              : null,
        createdAt: history.date || date,
      });
    }
  });

  /* ================= NOTIFICATIONS ================= */

  const notificationTypes = {
    feedback: "NEW_FEEDBACK",
    reminder: "TASK_DUE_SOON",
    deadline: "DEADLINE",
    approval: "STATUS_CHANGED",
    team: "TASK_ASSIGNED",
  };

  for (const notification of seedNotifications) {
    fixtures.notifications.push({
      id: nextId(),
      projectId:
        projectIds.get(notification.projectId) ?? null,
      projectTitle: notification.projectTitle || "",
      type:
        notificationTypes[notification.category] ||
        "TASK_ASSIGNED",
      message: notification.text,
      createdAt: notification.date || date,
      read: Boolean(notification.read),
    });
  }

  return fixtures;
}