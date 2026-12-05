export const SUBMISSION_STATUSES = Object.freeze([
  "Pending",
  "Submitted",
  "Under Review",
  "For Revision",
  "Resubmitted",
  "Approved",
]);

export const REVIEW_SOURCES = Object.freeze({
  REGISTERED_ADVISER: "REGISTERED_ADVISER",
  EXTERNAL_ADVISER: "EXTERNAL_ADVISER",
});

export const sameId = (a, b) =>
  a !== null &&
  a !== undefined &&
  a !== "" &&
  b !== null &&
  b !== undefined &&
  b !== "" &&
  String(a) === String(b);

export function getSubmissionHistory(
  submissions = [],
  componentId
) {
  return submissions
    .filter((submission) =>
      sameId(submission.componentId, componentId)
    )
    .sort(
      (a, b) =>
        Number(b.version || 0) -
        Number(a.version || 0)
    );
}

export function getLatestSubmission(
  submissions = [],
  componentId
) {
  return (
    getSubmissionHistory(
      submissions,
      componentId
    )[0] || null
  );
}

// Review readiness is distinct from section status and role permissions.
export function getReviewRecordIssue(component, submissions = []) {
  if (!component || !["Submitted", "Under Review", "Resubmitted"].includes(component.status)) return null;
  const latest = getLatestSubmission(submissions, component.id);
  if (!latest) return "No submission record exists for this section.";
  if (latest.status !== component.status) return "The latest submission and section statuses are inconsistent.";
  return null;
}

export function getOpenTaskCount(
  component,
  tasks = []
) {
  const derived = tasks.filter(
    (task) =>
      !task.archived &&
      sameId(task.componentId, component?.id) &&
      task.status !== "Done"
  ).length;

  return Math.max(
    derived,
    Number(component?.openTaskCount || 0)
  );
}

export function validateSubmission({
  component,
  submissions = [],
  tasks = [],
  feedback = [],
  permissions,
  reference,
  notes = "",
}) {
  if (!component || component.archived) {
    return "An active project section is required.";
  }

  if (!permissions?.canSubmitWork) {
    return "You do not have permission to submit work.";
  }

  const status = component.status;

  if (
    status !== "Pending" &&
    status !== "For Revision"
  ) {
    return "This section is not accepting submissions.";
  }

  const cleanReference = String(
    reference || ""
  ).trim();

  if (!cleanReference) {
    return "Enter a submission reference or document link.";
  }

  if (cleanReference.length > 500) {
    return "Submission reference must not exceed 500 characters.";
  }

  try {
    const url = new URL(cleanReference);
    if (!/^https?:\/\//i.test(cleanReference) || !["http:", "https:"].includes(url.protocol) || !url.hostname || url.username || url.password || /\s/.test(cleanReference)) {
      return "Enter a valid HTTP or HTTPS document link.";
    }
  } catch {
    return "Enter a valid HTTP or HTTPS document link.";
  }

  if (String(notes || "").trim().length > 2000) {
    return "Submission notes must not exceed 2000 characters.";
  }

  const latest = getLatestSubmission(
    submissions,
    component.id
  );

  if (status === "Pending" && latest) {
    return "Existing submission records require reconciliation.";
  }

  if (status === "For Revision") {
    if (!latest || latest.status !== "For Revision") {
      return "The previous submission record is inconsistent.";
    }

    if (getOpenTaskCount(component, tasks) > 0) {
      return "Complete all remaining tasks before resubmitting.";
    }
    if (!tasks.some(task => !task.archived && sameId(task.componentId, component.id) &&
      feedback.some(item => sameId(item.id, task.feedbackId) && sameId(item.sourceSubmissionId, latest.id)))) {
      return "Create at least one task from the latest submission feedback before resubmitting.";
    }
  }

  return null;
}

export function validateReview({
  component,
  submissions = [],
  tasks = [],
  permissions,
  status,
  note = "",
  expectedSubmissionId,
  reviewerName,
}) {
  if (!component || component.archived) {
    return "An active project section is required.";
  }

  if (!permissions?.canReviewSubmission) {
    return "You do not have permission to review this submission.";
  }

  const allowed =
    permissions.getAllowedReviewStatuses(
      component
    );

  if (!allowed.includes(status)) {
    return "This review decision is not available.";
  }

  const latest = getLatestSubmission(
    submissions,
    component.id
  );

  if (!latest) {
    return "Submit the section before recording a review.";
  }

  if (
    expectedSubmissionId === undefined ||
    expectedSubmissionId === null ||
    expectedSubmissionId === ""
  ) {
    return "Select the submission being reviewed.";
  }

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
    return "Invalid expected submission ID.";
  }

  if (!sameId(expectedSubmissionId, latest.id)) {
    return "The submission has changed. Reset the review draft and inspect the latest submission.";
  }

  if (latest.status !== component.status) {
    return "The submission and section statuses are inconsistent.";
  }

  if (
    status === "Approved" &&
    getOpenTaskCount(component, tasks) > 0
  ) {
    return "Complete all remaining tasks before approval.";
  }

  if (permissions.canRecordExternalReview) {
    const cleanReviewerName = String(
      reviewerName || ""
    ).trim();

    if (!cleanReviewerName) {
      return "Enter the external adviser name.";
    }

    if (cleanReviewerName.length > 150) {
      return "Reviewer name cannot exceed 150 characters.";
    }
  }

  const cleanNote = String(note || "").trim();

  if (
    permissions.canRecordExternalReview &&
    !cleanNote
  ) {
    return "Document the external adviser's decision.";
  }

  if (
    status === "For Revision" &&
    !cleanNote
  ) {
    return "Enter the required revision instructions.";
  }

  if (cleanNote.length > 1000) {
    return "Review notes must not exceed 1000 characters.";
  }

  return null;
}

export function getReviewSourceLabel(source) {
  switch (source) {
    case REVIEW_SOURCES.REGISTERED_ADVISER:
      return "Registered adviser";

    case REVIEW_SOURCES.EXTERNAL_ADVISER:
      return "External adviser decision";

    default:
      return "Review source not recorded";
  }
}

export function getSubmissionActionLabel(component) {
  return component?.status === "For Revision"
    ? "Resubmit Work"
    : "Submit Work";
}

export function getSubmissionStatus(component) {
  switch (component?.status) {
    case "Pending":
      return "Submitted";

    case "For Revision":
      return "Resubmitted";

    default:
      return null;
  }
}
