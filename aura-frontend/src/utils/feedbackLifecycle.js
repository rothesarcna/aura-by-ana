

export const FEEDBACK_STATUSES = Object.freeze([
  "Open",
  "Resolved",
  "Superseded",
]);

// ==========================================
// RELATIONSHIP HELPERS
// ==========================================

export function hasId(value) {
  return (
    value !== null &&
    value !== undefined &&
    String(value).trim() !== ""
  );
}

export function sameId(a, b) {
  return (
    hasId(a) &&
    hasId(b) &&
    String(a) === String(b)
  );
}

export function findById(items, id) {
  if (!Array.isArray(items) || !hasId(id)) {
    return null;
  }

  return (
    items.find((item) => sameId(item?.id, id)) ||
    null
  );
}

function sameScope(a, b) {
  return (
    sameId(a?.projectId, b?.projectId) &&
    sameId(a?.componentId, b?.componentId)
  );
}

// ==========================================
// FEEDBACK VERSION HISTORY
// ==========================================

export function getFeedbackVersions(
  feedback,
  feedbackAll = []
) {
  if (!feedback || !hasId(feedback.id)) {
    return [];
  }

  const records = Array.isArray(feedbackAll)
    ? feedbackAll
    : [];

  const visited = new Set();
  let first = feedback;

  // Find the original feedback version.

  while (first) {
    const id = String(first.id);

    if (visited.has(id)) {
      return [];
    }

    visited.add(id);

    if (!hasId(first.previousFeedbackId)) {
      break;
    }

    const previous = findById(
      records,
      first.previousFeedbackId
    );

    if (
      !previous ||
      !sameScope(feedback, previous)
    ) {
      return [];
    }

    first = previous;
  }

  // Traverse forward through the version chain.

  visited.clear();

  const versions = [];
  let current = first;

  while (current) {
    const id = String(current.id);

    if (
      visited.has(id) ||
      !sameScope(feedback, current)
    ) {
      return [];
    }

    visited.add(id);
    versions.push(current);

    const successors = records.filter(
      (item) =>
        sameId(
          item.previousFeedbackId,
          current.id
        )
    );

    // Multiple successors indicate an invalid chain.

    if (successors.length > 1) {
      return [];
    }

    const next = successors[0] || null;

    if (
      hasId(current.supersededById) &&
      !sameId(
        current.supersededById,
        next?.id
      )
    ) {
      return [];
    }

    current = next;
  }

  return visited.has(String(feedback.id))
    ? versions
    : [];
}

export function getLatestFeedback(
  feedback,
  feedbackAll = []
) {
  const versions = getFeedbackVersions(
    feedback,
    feedbackAll
  );

  return versions.length
    ? versions[versions.length - 1]
    : null;
}

// ==========================================
// LINKED TASKS
// ==========================================

export function getLinkedTasks(
  feedback,
  feedbackAll = [],
  tasks = [],
  options = {}
) {
  if (!feedback || feedback.archived) {
    return [];
  }

  const { includeVersions = true } = options;

  const versions = includeVersions
    ? getFeedbackVersions(
        feedback,
        feedbackAll
      )
    : [feedback];

  const ids = new Set(
    versions.map((item) => String(item.id))
  );

  return tasks.filter(
    (task) =>
      task &&
      !task.archived &&
      hasId(task.feedbackId) &&
      ids.has(String(task.feedbackId)) &&
      sameId(
        task.projectId,
        feedback.projectId
      ) &&
      sameId(
        task.componentId,
        feedback.componentId
      )
  );
}

// ==========================================
// FEEDBACK STATISTICS
// ==========================================

export function getFeedbackTaskStats(
  feedback,
  feedbackAll = [],
  tasks = []
) {
  const linked = getLinkedTasks(
    feedback,
    feedbackAll,
    tasks,
    {
      includeVersions:
        feedback?.status !== "Superseded",
    }
  );

  const completed = linked.filter(
    (task) => task.status === "Done"
  ).length;

  const total = linked.length;
  const open = total - completed;

  return {
    tasks: linked,
    totalTaskCount: total,
    completedTaskCount: completed,
    openTaskCount: open,

    completionRate: total
      ? Math.round(
          (completed / total) * 100
        )
      : 0,
  };
}

// ==========================================
// EDITABILITY VALIDATION
// ==========================================

export function validateFeedbackEdit({
  feedback,
  feedbackAll = [],
  components = [],
  projectId,
}) {
  if (
    !feedback ||
    !sameId(feedback.projectId, projectId)
  ) {
    return "Feedback not found in this project.";
  }

  const component = findById(
    components,
    feedback.componentId
  );

  if (
    !component ||
    component.archived ||
    !sameId(component.projectId, projectId)
  ) {
    return (
      "This feedback belongs to an unavailable " +
      "or archived section."
    );
  }

  if (feedback.status === "Superseded") {
    return (
      "This version was replaced by a newer " +
      "one and can no longer be changed."
    );
  }

  const latest = getLatestFeedback(
    feedback,
    feedbackAll
  );

  if (
    !latest ||
    !sameId(latest.id, feedback.id)
  ) {
    return (
      "Only the latest valid feedback " +
      "version can be changed."
    );
  }

  return "";
}

// ==========================================
// RESOLUTION VALIDATION
// ==========================================

export function validateFeedbackStatus({
  feedback,
  feedbackAll = [],
  components = [],
  tasks = [],
  projectId,
  status,
}) {
  const error = validateFeedbackEdit({
    feedback,
    feedbackAll,
    components,
    projectId,
  });

  if (error) {
    return error;
  }

  if (
    status !== "Open" &&
    status !== "Resolved"
  ) {
    return "Invalid feedback status.";
  }

  if (status === "Resolved") {
    const stats = getFeedbackTaskStats(
      feedback,
      feedbackAll,
      tasks
    );

    // Respect both the loaded workspace and
    // the server-calculated feedback counts.

    const serverOpen = Number(
      feedback.openTaskCount || 0
    );

    const unfinished = Math.max(
      stats.openTaskCount,
      Number.isFinite(serverOpen)
        ? serverOpen
        : 0
    );

    if (unfinished > 0) {
      return (
        `Complete all ${unfinished} unfinished ` +
        "linked task(s) before resolving " +
        "this feedback."
      );
    }
  }

  return "";
}

// ==========================================
// TASK CREATION VALIDATION
// ==========================================

export function validateTaskCreation({
  projectId,
  componentId,
  feedbackId,
  components = [],
  feedbackAll = [],
}) {
  let feedback = null;
  let sectionId = componentId;

  if (hasId(feedbackId)) {
    feedback = findById(
      feedbackAll,
      feedbackId
    );

    const error = validateFeedbackEdit({
      feedback,
      feedbackAll,
      components,
      projectId,
    });

    if (error) {
      return error;
    }

    if (feedback.status !== "Open") {
      return (
        "Only open feedback can receive " +
        "new linked tasks. Reopen the " +
        "feedback before adding an action."
      );
    }

    if (
      hasId(sectionId) &&
      !sameId(
        sectionId,
        feedback.componentId
      )
    ) {
      return (
        "The selected section does not " +
        "match the feedback."
      );
    }

    sectionId = feedback.componentId;
  }

  const component = findById(
    components,
    sectionId
  );

  if (
    !component ||
    component.archived ||
    !sameId(component.projectId, projectId)
  ) {
    return "Select a valid project section.";
  }

  if (component.status === "Approved") {
    return (
      "New tasks cannot be added to " +
      "an approved section."
    );
  }

  return "";
}

// ==========================================
// REVISION RELATIONSHIP VALIDATION
// ==========================================

export function validateRevision({
  projectId,
  feedbackId,
  taskId,
  componentId,
  feedbackAll = [],
  tasks = [],
  components = [],
  summary,
}) {
  if (!String(summary || "").trim()) {
    return (
      "Describe the changes made " +
      "before recording a revision."
    );
  }

  let sectionId = componentId;

  let feedback = hasId(feedbackId)
    ? findById(feedbackAll, feedbackId)
    : null;

  const task = hasId(taskId)
    ? findById(tasks, taskId)
    : null;

  if (hasId(feedbackId) && !feedback) {
    return "Feedback not found.";
  }

  if (hasId(taskId) && !task) {
    return "Task not found.";
  }

  if (task) {
    if (
      task.archived ||
      !sameId(task.projectId, projectId)
    ) {
      return "Select a valid active task.";
    }

    if (
      feedback &&
      !sameId(
        task.feedbackId,
        feedback.id
      )
    ) {
      return (
        "That task does not belong " +
        "to the selected feedback."
      );
    }

    if (
      hasId(sectionId) &&
      !sameId(sectionId, task.componentId)
    ) {
      return (
        "The selected section does not " +
        "match the task."
      );
    }

    sectionId = task.componentId;

    if (!feedback && hasId(task.feedbackId)) {
      feedback = findById(
        feedbackAll,
        task.feedbackId
      );

      if (!feedback) {
        return "The linked feedback is unavailable.";
      }
    }
  }

  if (feedback) {
    if (
      !sameId(feedback.projectId, projectId)
    ) {
      return (
        "The feedback does not belong " +
        "to this project."
      );
    }

    if (
      hasId(sectionId) &&
      !sameId(
        sectionId,
        feedback.componentId
      )
    ) {
      return (
        "The selected section does not " +
        "match the feedback."
      );
    }

    sectionId = feedback.componentId;

    // Superseded feedback is allowed here.
    // Recording a revision does not modify
    // the original instructions.
  }

  const component = findById(
    components,
    sectionId
  );

  if (
    !component ||
    component.archived ||
    !sameId(component.projectId, projectId)
  ) {
    return "Select a valid project section.";
  }

  return "";
}
