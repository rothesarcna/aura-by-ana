
import { api } from "./apiClient";

const sid = (v) =>
  v === null || v === undefined ? "" : String(v);

export const toNumber = (v) =>
  v === "" || v === null || v === undefined
    ? null
    : Number(v);

const data = (promise) =>
  promise.then((r) => r.data);

const count = (value) => {
  const n = Number(value);

  return Number.isFinite(n)
    ? Math.max(0, Math.trunc(n))
    : 0;
};

const percentage = (value) =>
  Math.min(100, count(value));

// ==========================================
// RESPONSE MAPPERS
// ==========================================

const APPROVAL_FOR_STATUS = {
  Pending: "Not Requested",
  Submitted: "Pending",
  "Under Review": "Pending",
  Resubmitted: "Pending",
  "For Revision": "Rejected",
  Approved: "Approved",
};

// ==========================================
// MEMBERS
// ==========================================

export const mapProjectFile = (file) => {
  const bytes = Number(file.sizeBytes || 0);

  const size =
    file.sizeBytes == null
      ? ""
      : bytes >= 1024 * 1024
        ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
        : bytes >= 1024
          ? `${(bytes / 1024).toFixed(1)} KB`
          : `${bytes} B`;

  return {
    ...file,
    id: sid(file.id),
    projectId: sid(file.projectId),
    componentId: sid(file.componentId),
    kind: String(file.kind || "").toLowerCase(),
    name: file.name || "",
    url: file.url || "",
    originalFilename: file.originalFilename || "",
    contentType: file.contentType || "",
    sizeBytes: file.sizeBytes ?? null,
    size,
    addedById: sid(file.addedById),
    addedBy: file.addedBy || "",
    date: file.createdAt || null,
    updatedAt: file.updatedAt || null,
    canEdit: Boolean(file.canEdit),
    canDelete: Boolean(file.canDelete),
    source: "document",
    isSubmission: false,
  };
};

export const mapSubmission = (s) => ({
  ...s,
  id: sid(s.id),
  componentId: sid(s.componentId),
  version: count(s.version),
  reference: s.reference || "",
  notes: s.notes || "",
  status: s.status || "Pending",
  submittedBy: s.submittedBy || "",
  submittedById: sid(s.submittedById),
  submittedAt: s.submittedAt || null,
  reviewedById: sid(s.reviewedById),
  reviewedBy: s.reviewedBy || "",
  reviewerName: s.reviewerName || "",
  reviewSource: s.reviewSource || "",
  reviewNotes: s.reviewNotes || "",
  reviewedAt: s.reviewedAt || null,
});

export const mapMember = (m) => ({
  id: sid(m.id),
  name: m.name || "",
  role: m.role || "Member",
  email: m.email || "",
  userId: sid(m.userId),
  accountRole: m.accountRole || "",

  registered: Boolean(m.registered),
  active: m.active !== false,
  owner: Boolean(m.owner),

  responsibilities: String(m.responsibilities || "")
    .split(/\r?\n/)
    .map((text) => text.trim())
    .filter(Boolean),

  assignedTaskCount: count(m.assignedTaskCount),
  completedTaskCount: count(m.completedTaskCount),
  openTaskCount: count(m.openTaskCount),
  overdueTaskCount: count(m.overdueTaskCount),
  ownedComponentCount: count(m.ownedComponentCount),

  taskCompletionRate: percentage(
    m.taskCompletionRate
  ),
});

// ==========================================
// PROJECTS
// ==========================================

export const mapProject = (p) => {
  const memberships = (p.members || []).map(mapMember);

  return {
    id: sid(p.id),
    title: p.title,
    type: p.type || "",
    startDate: p.startDate || "",
    status: p.status || "Pending",
    description: p.description || "",
    semester: p.semester || "",
    subjectSection: p.subjectSection || "",
    professor: p.professor || p.adviser || "",
    deadline: p.deadline || "",

    // Compatibility with existing project cards.
    members: memberships.map((m) => m.name),

    // Actual membership records.
    memberships,

    // Backend-calculated overall progress.
    progress: percentage(p.progress),

    ownerId: sid(p.ownerId),

    componentCount: count(p.componentCount),

    openTaskCount: count(p.openTaskCount),

    unresolvedFeedbackCount: count(
      p.unresolvedFeedbackCount
    ),

    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
};

// ==========================================
// COMPONENTS
// ==========================================

export const mapComponent = (c) => ({
  id: sid(c.id),
  projectId: sid(c.projectId),

  name: c.name,
  description: c.description || "",
  type: c.type,
  status: c.status || "Pending",

  approval:
    APPROVAL_FOR_STATUS[c.status] ?? "Not Requested",

  // The backend is the authoritative
  // source of section progress.
  progress: percentage(c.progress),

  // Automatic progress statistics.
  totalTaskCount: count(c.totalTaskCount),

  completedTaskCount: count(
    c.completedTaskCount
  ),

  openTaskCount: count(c.openTaskCount),

  openFeedbackCount: count(
    c.openFeedbackCount
  ),

  // Detect inconsistent historical approvals.
  approvalConflict: Boolean(c.approvalConflict),

  due: c.dueDate || "",

  owner: sid(c.ownerId),

  ownerName: c.ownerName || "",

  overdue: Boolean(c.overdue),

  createdAt: c.createdAt,
  updatedAt: c.updatedAt,
});

// ==========================================
// FEEDBACK
// ==========================================

export const mapFeedback = (f) => ({
  id: sid(f.id),
  projectId: sid(f.projectId),
  componentId: sid(f.componentId),
  componentName: f.componentName || "",

  type: String(f.type || "Feedback").toLowerCase(),

  status: f.status,

  author: f.givenBy || f.recordedBy || "",

  recordedBy: f.recordedBy || "",
  recordedByUserId: sid(f.recordedByUserId),
  recordedByRole: String(f.recordedByRole || "")
    .trim()
    .toLowerCase(),

  date: f.receivedOn || f.createdAt,

  text: f.text,

  version: f.version || 1,

  sourceSubmissionId: sid(
    f.sourceSubmissionId
  ),

  sourceSubmissionVersion:
    f.sourceSubmissionVersion == null
      ? null
      : Number(f.sourceSubmissionVersion),

  sourceReviewSource:
    f.sourceReviewSource || null,

  // Server-calculated feedback lifecycle statistics.
  totalTaskCount: count(f.totalTaskCount),
  openTaskCount: count(f.openTaskCount),

  completedTaskCount: Math.max(
    0,
    count(f.totalTaskCount) - count(f.openTaskCount)
  ),

  resolvedAt: f.resolvedAt || null,
  createdAt: f.createdAt || null,

  previousFeedbackId: sid(
    f.previousFeedbackId
  ),

  supersededById: sid(
    f.supersededById
  ),

  clarifiesFeedbackId: sid(
    f.clarifiesFeedbackId
  ),

  possibleConflicts:
    (f.possibleConflicts || []).map(String),

  replies: (f.replies || []).map((r) => ({
    id: sid(r.id),
    author: r.author,
    date: r.createdAt,
    text: r.text,
  })),
});

// ==========================================
// REVISION TASKS
// ==========================================

export const mapTask = (t) => ({
  id: sid(t.id),
  projectId: sid(t.projectId),

  title: t.title,
  description: t.description || "",

  assignee: sid(t.assigneeId),
  assigneeName: t.assigneeName || "",

  componentId: sid(t.componentId),
  componentName: t.componentName || "",

  feedbackId: sid(t.feedbackId),

  priority: t.priority || "Medium",

  urgency: t.urgency ?? 0,

  status: t.status,

  due: t.dueDate || "",

  overdue: Boolean(t.overdue),

  completedAt: t.completedAt,
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
});

// ==========================================
// HISTORY
// ==========================================

const historyKind = (h) => {
  if (h.type === "Revision") {
    return "revision";
  }

  if (h.type === "Feedback") {
    return "feedback";
  }

  if (h.type === "Status Change") {
    if (h.newValue === "Approved") {
      return "approval";
    }

    if (
      h.newValue === "Submitted" ||
      h.newValue === "Resubmitted"
    ) {
      return "submission";
    }
  }

  return "change";
};

export const mapHistory = (h) => ({
  id: sid(h.id),

  // Retained for compatibility with existing views.
  hash: Number(h.id)
    .toString(16)
    .padStart(7, "0"),

  // Existing frontend event category.
  type: historyKind(h),

  // Original backend event type.
  eventType: h.type,

  message: h.message,

  // Actual recorded actor.
  author: h.actorName || "System",

  actorId: sid(h.actorId),

  date: h.createdAt,

  // Preserve academic section relationship.
  componentId: sid(h.componentId),

  componentName: h.componentName || "",

  // Preserve original feedback relationship.
  feedbackId: sid(h.feedbackId),

  // Preserve original revision task relationship.
  taskId: sid(h.taskId),

  // Preserve historical status transitions.
  oldValue: h.oldValue ?? null,

  newValue: h.newValue ?? null,

  // Retained for compatibility with existing views.
  changes: {
    added: 0,
    removed: 0,
  },
});

// ==========================================
// REVISION VIEWS
// ==========================================

export const deriveRevisions = (
  components,
  tasks
) =>
  components.map((c) => ({
    id: c.id,

    componentId: c.id,

    title: `${c.name} – Revision`,

    status: c.status,

    // Reuse the backend-calculated progress.
    progress: percentage(c.progress),

    totalTaskCount: count(
      c.totalTaskCount
    ),

    completedTaskCount: count(
      c.completedTaskCount
    ),

    openTaskCount: count(
      c.openTaskCount
    ),

    approvalConflict: Boolean(
      c.approvalConflict
    ),

    tasks: tasks
      .filter(
        (t) =>
          String(t.componentId) === String(c.id)
      )
      .map((t) => ({
        id: t.id,

        text: t.title,

        done: t.status === "Done",

        assignee: t.assignee,

        feedbackId: t.feedbackId,
      })),
  }));

// ==========================================
// NOTIFICATIONS
// ==========================================

const NOTE_CATEGORY = Object.freeze({
  NEW_FEEDBACK: "feedback",
  CLARIFICATION: "feedback",
  CLARIFICATION_PENDING: "feedback",

  TASK_ASSIGNED: "team",
  TASK_OVERDUE: "reminder",
  TASK_DUE_SOON: "reminder",

  STATUS_CHANGED: "approval",
  WORK_SUBMITTED: "approval",
  WORK_RESUBMITTED: "approval",

  DEADLINE: "deadline",
  SECTION_OVERDUE: "deadline",

  DOCUMENT_ADDED: "team",
  DOCUMENT_UPLOADED: "team",
  DOCUMENT_UPDATED: "team",
  DOCUMENT_REMOVED: "team",

  MEMBER_ADDED: "team",
  MEMBER_REACTIVATED: "team",
  MEMBER_UPDATED: "team",
  MEMBER_REMOVED: "team",
});

export const mapNotification = (n) => ({
  type: n.type || "",
  id: sid(n.id),

  category:
    NOTE_CATEGORY[n.type] || "team",

  text: n.message,

  date: n.createdAt,

  read: Boolean(n.read),

  projectId: sid(n.projectId),

  projectTitle: n.projectTitle || "",

  targetType: n.targetType || null,

  targetId: sid(n.targetId),
});

// ==========================================
// API REQUEST HELPERS
// ==========================================

const P = (projectId) =>
  `/projects/${projectId}`;

/**
 * Progress is a server-calculated value.
 *
 * Strip legacy manual progress fields from
 * component creation and update requests.
 *
 * This also protects against older forms
 * that still include a progress property.
 */
const componentPayload = (body = {}) => {
  const {
    progress,
    totalTaskCount,
    completedTaskCount,
    openTaskCount,
    openFeedbackCount,
    approvalConflict,
    ...payload
  } = body;

  return payload;
};

// ==========================================
// PROJECT API
// ==========================================

export const projectApi = {

  // ========================================
  // PROJECT FILES AND LINKS
  // ========================================

  listFiles: (projectId) =>
    data(
      api.get(`${P(projectId)}/files`)
    ).then((list) => list.map(mapProjectFile)),

  getFile: (projectId, fileId) =>
    data(
      api.get(`${P(projectId)}/files/${fileId}`)
    ).then(mapProjectFile),

  addFileLink: (projectId, body) =>
    data(
      api.post(`${P(projectId)}/files`, {
        kind: String(body.kind || "LINK").toUpperCase(),
        name: String(body.name || "").trim(),
        url: String(body.url || "").trim(),
        componentId: toNumber(body.componentId),
      })
    ).then(mapProjectFile),

  uploadFile: (projectId, body) => {
    const form = new FormData();

    form.append("file", body.file);

    if (body.name?.trim()) {
      form.append("name", body.name.trim());
    }

    if (body.componentId) {
      form.append("componentId", String(body.componentId));
    }

    return data(
      api.post(`${P(projectId)}/files/upload`, form, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      })
    ).then(mapProjectFile);
  },

  updateFile: (projectId, fileId, body) =>
    data(
      api.put(`${P(projectId)}/files/${fileId}`, {
        name: String(body.name || "").trim(),
        url: body.url?.trim() || null,
        componentId: toNumber(body.componentId),
      })
    ).then(mapProjectFile),

  deleteFile: (projectId, fileId) =>
    data(
      api.delete(`${P(projectId)}/files/${fileId}`)
    ),

  downloadFile: async (projectId, fileId, filename) => {
    const response = await api.get(
      `${P(projectId)}/files/${fileId}/download`,
      {
        responseType: "blob",
      }
    );

    const blob = response.data instanceof Blob
      ? response.data
      : new Blob([response.data], {
          type: "application/octet-stream",
        });

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");

    anchor.href = url;
    anchor.download = filename || "document";
    document.body.appendChild(anchor);

    try {
      anchor.click();
    } finally {
      anchor.remove();

      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);
    }

    return true;
  },


  // ========================================
  // PROJECTS
  // ========================================

  listProjects: () =>
    data(api.get("/projects"))
      .then((list) =>
        list.map(mapProject)
      ),

  getProject: (id) =>
    data(api.get(P(id)))
      .then(mapProject),

  createProject: (body) =>
    data(api.post("/projects", body))
      .then(mapProject),

  updateProject: (id, body) =>
    data(api.put(P(id), body))
      .then(mapProject),

  deleteProject: (id) =>
    data(api.delete(P(id))),

  // ========================================
  // WORKSPACE
  // ========================================

  async loadWorkspace(projectId) {
    const [
      components,
      feedback,
      tasks,
      members,
      history,
    ] = await Promise.all([

      data(
        api.get(`${P(projectId)}/components`)
      ),

      data(
        api.get(`${P(projectId)}/feedback`, {
          params: {
            includeSuperseded: true,
          },
        })
      ),

      data(
        api.get(`${P(projectId)}/tasks`)
      ),

      data(
        api.get(`${P(projectId)}/members`)
      ),

      data(
        api.get(`${P(projectId)}/history`)
      ),
    ]);

    const isUrl = (v) =>
      /^https?:/i.test(v || "");

    const submissions = await data(
      api.get(`${P(projectId)}/submissions`)
    ).then((list) => list.map(mapSubmission));

    const files = await projectApi.listFiles(projectId);

    return {
      submissions,
      files,

      components:
        components.map(mapComponent),

      feedbackAll:
        feedback.map(mapFeedback),

      tasks:
        tasks.map(mapTask),

      members:
        members.map(mapMember),

      history:
        history.map(mapHistory),
    };
  },

  // ========================================
  // MEMBERSHIP
  // ========================================

  listMembers: (projectId) =>
    data(
      api.get(`${P(projectId)}/members`)
    ).then((list) =>
      list.map(mapMember)
    ),

  addMember: (projectId, body) =>
    data(
      api.post(
        `${P(projectId)}/members`,
        body
      )
    ).then(mapMember),

  updateMember: (
    projectId,
    memberId,
    body
  ) =>
    data(
      api.put(
        `${P(projectId)}/members/${memberId}`,
        body
      )
    ).then(mapMember),

  removeMember: (
    projectId,
    memberId
  ) =>
    data(
      api.delete(
        `${P(projectId)}/members/${memberId}`
      )
    ),

  // ========================================
  // COMPONENTS
  // ========================================

  createComponent: (
    projectId,
    body
  ) =>
    data(
      api.post(
        `${P(projectId)}/components`,
        componentPayload(body)
      )
    ).then(mapComponent),

  updateComponent: (
    projectId,
    id,
    body
  ) =>
    data(
      api.put(
        `${P(projectId)}/components/${id}`,
        componentPayload(body)
      )
    ).then(mapComponent),

  setComponentStatus: (
    projectId,
    id,
    status,
    note,
    expectedSubmissionId = null,
    reviewerName = null
  ) =>
    data(
      api.patch(
        `${P(projectId)}/components/${id}/status`,
        {
          status,
          note,
          expectedSubmissionId,
          reviewerName,
        }
      )
    ).then(mapComponent),

  deleteComponent: (
    projectId,
    id
  ) =>
    data(
      api.delete(
        `${P(projectId)}/components/${id}`
      )
    ),

  // ========================================
  // FEEDBACK
  // ========================================

  createFeedback: (
    projectId,
    body
  ) =>
    data(
      api.post(
        `${P(projectId)}/feedback`,
        body
      )
    ).then(mapFeedback),

  reviseFeedback: (
    projectId,
    id,
    body
  ) =>
    data(
      api.post(
        `${P(projectId)}/feedback/${id}/revise`,
        body
      )
    ).then((d) =>
      mapFeedback(d.feedback)
    ),

  setFeedbackStatus: (
    projectId,
    id,
    status
  ) =>
    data(
      api.patch(
        `${P(projectId)}/feedback/${id}/status`,
        { status }
      )
    ).then(mapFeedback),

  addReply: (
    projectId,
    id,
    text
  ) =>
    data(
      api.post(
        `${P(projectId)}/feedback/${id}/replies`,
        { text }
      )
    ),

  // ========================================
  // TASKS
  // ========================================

  createTask: (
    projectId,
    body
  ) =>
    data(
      api.post(
        `${P(projectId)}/tasks`,
        body
      )
    ).then(mapTask),

  createFeedbackTask: (
    projectId,
    feedbackId,
    body
  ) =>
    data(
      api.post(
        `${P(projectId)}/feedback/${feedbackId}/tasks`,
        body
      )
    ).then(mapTask),

  updateTask: (
    projectId,
    id,
    body
  ) =>
    data(
      api.put(
        `${P(projectId)}/tasks/${id}`,
        body
      )
    ).then(mapTask),

  setTaskStatus: (
    projectId,
    id,
    status
  ) =>
    data(
      api.patch(
        `${P(projectId)}/tasks/${id}/status`,
        { status }
      )
    ).then(mapTask),

  deleteTask: (
    projectId,
    id
  ) =>
    data(
      api.delete(
        `${P(projectId)}/tasks/${id}`
      )
    ),

  // ========================================
  // REVISION HISTORY
  // ========================================

  recordRevision: (
    projectId,
    body
  ) =>
    data(
      api.post(
        `${P(projectId)}/revisions`,
        body
      )
    ).then(mapHistory),

  // ========================================
  // SUBMISSIONS
  // ========================================

  addSubmission: (
    projectId,
    componentId,
    body
  ) =>
    data(
      api.post(
        `${P(projectId)}/components/${componentId}/submissions`,
        body
      )
    ).then(mapSubmission),

  // ========================================
  // NOTIFICATIONS
  // ========================================

  listNotifications: () =>
    data(
      api.get("/notifications")
    ).then((list) =>
      list.map(mapNotification)
    ),

  markNotificationRead: (id) =>
    data(
      api.patch(`/notifications/${id}/read`)
    ).then(mapNotification),

  markNotificationsRead: (ids) =>
    data(
      api.patch("/notifications/read-batch", {
        ids: ids.map(Number),
      })
    ).then((list) =>
      list.map(mapNotification)
    ),

  markAllNotificationsRead: () =>
    data(
      api.patch("/notifications/read-all")
    ).then((list) =>
      list.map(mapNotification)
    ),

  // ========================================
  // AI ASSISTANT
  // ========================================

  suggestNextActions: (
    projectId,
    feedbackId
  ) =>
    data(
      api.post(
        `${P(projectId)}/assistant/feedback/${feedbackId}/next-actions`
      )
    ),

  askAssistant: (
    projectId,
    mode,
    componentId = null
  ) =>
    data(
      api.post(
        `${P(projectId)}/assistant/${mode}`,
        undefined,
        {
          params: componentId
            ? { componentId }
            : undefined,
        }
      )
    ),

  reviewSuggestion: (
    projectId,
    id,
    status,
    text
  ) =>
    data(
      api.patch(
        `${P(projectId)}/assistant/suggestions/${id}`,
        {
          status,
          text,
        }
      )
    ),

  // ========================================
  // REPORTS AND ANALYTICS
  // ========================================

  generateReport: (projectId) =>
    data(
      api.post(
        `${P(projectId)}/reports`,
        {}
      )
    ),

  getAnalytics: (projectId) =>
    data(
      api.get(`${P(projectId)}/analytics`)
    ),
};
