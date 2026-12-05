import { getLatestSubmission, getOpenTaskCount } from "./submissionLifecycle.js";
const REVIEW_STATUSES = [
  "Submitted",
  "Under Review",
  "Resubmitted",
];

const count = (value) => {
  const number = Number(value);

  return Number.isFinite(number)
    ? Math.max(0, Math.trunc(number))
    : 0;
};

const sameId = (a, b) =>
  a != null &&
  b != null &&
  String(a) === String(b);

const isActive = (item) =>
  item.archived !== true &&
  item.active !== false;

export function getSectionWorkflow(
  component,
  permissions,
  feedback = [],
  data = null
) {
  const status = component.status;

  const total = count(component.totalTaskCount);
  const completed = count(component.completedTaskCount);
  const remaining = count(component.openTaskCount);

  const currentFeedback = feedback.filter(
    (item) =>
      isActive(item) &&
      sameId(item.componentId, component.id) &&
      item.status !== "Superseded"
  );

  const academicFeedback = currentFeedback.filter(
    (item) =>
      String(item.type || "").toLowerCase() === "feedback"
  );

  const openFeedback = academicFeedback.filter(
    (item) => item.status === "Open"
  );

  const unplannedFeedback = openFeedback.filter(
    (item) => count(item.totalTaskCount) === 0
  );

  const openClarifications = currentFeedback.filter(
    (item) =>
      String(item.type || "").toLowerCase() ===
        "clarification" &&
      item.status === "Open"
  );

  const conflict =
    component.approvalConflict ||
    (status === "Approved" && remaining > 0);

  const stats = {
    total,
    completed,
    remaining,
    openFeedback: openFeedback.length,
    unplannedFeedback: unplannedFeedback.length,
    openClarifications: openClarifications.length,
  };

  const result = (
    key,
    title,
    description,
    action,
    panel,
    tone,
    group,
    rank
  ) => ({
    key,
    title,
    description,
    action,
    panel,
    tone,
    group,
    rank,
    ...stats,
  });

  if (conflict) {
    return result(
      "approval-conflict",
      "Approval conflict",
      "This approved section contains unfinished revision tasks. Review the affected records.",
      "View revision tasks",
      "section-tasks",
      "danger",
      "attention",
      0
    );
  }

  if (status === "Approved") {
    return result(
      "approved",
      "Section approved",
      "Academic review is complete.",
      "View approved work",
      "section-submissions",
      "success",
      "approved",
      6
    );
  }

  if (permissions.canReviewComponent(component)) {
    return result(
      "review",
      "Submission requires review",
      "Examine the latest submission and record the academic review decision.",
      permissions.isAdviser
        ? "Review submission"
        : "Record adviser decision",
      "section-submissions",
      "review",
      "attention",
      1
    );
  }

  if (REVIEW_STATUSES.includes(status)) {
    return result(
      "awaiting-review",
      "Awaiting academic review",
      "The submitted work is awaiting an academic review decision.",
      "View review status",
      "section-submissions",
      "review",
      "waiting",
      5
    );
  }

  if (permissions.isAdviser) {
    return result(
      "monitor",
      "Student work in progress",
      "Monitor feedback, clarification requests and revision tasks.",
      "Monitor progress",
      "section-feedback",
      "neutral",
      "waiting",
      4
    );
  }

  if (status === "For Revision" && permissions.canSubmitWork && data) {
    const latest = getLatestSubmission(data.submissions || [], component.id);
    const tasks = data.tasks || [];
    const linked = latest && tasks.some(task => isActive(task) && sameId(task.componentId, component.id) && feedback.some(item => sameId(item.id, task.feedbackId) && sameId(item.sourceSubmissionId, latest.id)));
    if (!linked) return result("plan-revisions", "Create revision tasks", "Create a task from the latest submission feedback.", "Create revision tasks", "section-feedback", "warning", "attention", 1);
    if (getOpenTaskCount(component, tasks) > 0) return result("complete-revisions", "Complete revision tasks", "Finish remaining tasks before resubmitting.", "Complete revision tasks", "section-tasks", "warning", "attention", 2);
    return result("resubmit", "Ready to resubmit", "Revision tasks are complete. Submit the revised document link.", "Resubmit revised work", "section-submissions", "success", "attention", 3);
  }

  if (unplannedFeedback.length > 0) {
    const number = unplannedFeedback.length;

    return result(
      "plan-revisions",
      "Revisions need planning",
      `${number} open feedback ${
        number === 1 ? "item has" : "items have"
      } no linked revision tasks. Review the feedback and create actions where necessary.`,
      "Plan revisions",
      "section-feedback",
      "warning",
      "attention",
      1
    );
  }

  if (remaining > 0) {
    return result(
      "complete-revisions",
      "Complete remaining revisions",
      `${remaining} unfinished revision ${
        remaining === 1 ? "task remains" : "tasks remain"
      }.`,
      "Continue revisions",
      "section-tasks",
      "warning",
      "attention",
      2
    );
  }

  if (status === "For Revision" && total === 0) {
    return result(
      "review-requirements",
      "Revision requirements need review",
      "No revision tasks have been recorded. Review the feedback and determine whether revision tasks are needed.",
      "Review requirements",
      "section-feedback",
      "warning",
      "attention",
      1
    );
  }

  if (openClarifications.length > 0) {
    return result(
      "review-clarifications",
      "Open clarification requests",
      "Review the clarification requests and available replies before continuing.",
      "Review clarifications",
      "section-clarifications",
      "warning",
      "attention",
      2
    );
  }

  if (permissions.canSubmitComponent(component)) {
    if (status === "For Revision") {
      return result(
        "resubmit",
        "Ready to prepare resubmission",
        "No unfinished revision tasks remain. Check the revised academic work before resubmitting.",
        "Prepare resubmission",
        "section-submissions",
        "success",
        "attention",
        3
      );
    }

    return result(
      "prepare-submission",
      "Prepare your submission",
      "Prepare your academic work and submit it when ready.",
      "Prepare submission",
      "section-submissions",
      "neutral",
      "attention",
      4
    );
  }

  return result(
    "view-section",
    "Academic work in progress",
    "Review the current academic section and its records.",
    "Open section",
    "section-feedback",
    "neutral",
    "waiting",
    5
  );
}