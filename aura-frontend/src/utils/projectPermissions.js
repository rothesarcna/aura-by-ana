
export const ACADEMIC_ROLES = Object.freeze([
  "Team Leader",
  "Project Manager",
  "Researcher",
  "Programmer",
  "Developer",
  "UI/UX Designer",
  "Designer",
  "Documenter",
  "Quality Assurance",
  "Tester",
  "Data Analyst",
  "Business Analyst",
  "Presenter",
  "Member",
]);

export const TASK_STATUSES = Object.freeze([
  "To Do",
  "In Progress",
  "Needs Clarification",
  "Done",
]);

export const TASK_PRIORITIES = Object.freeze([
  "Low",
  "Medium",
  "High",
  "Urgent",
]);

export const REVIEW_SOURCES = Object.freeze({
  REGISTERED_ADVISER: "REGISTERED_ADVISER",
  EXTERNAL_ADVISER: "EXTERNAL_ADVISER",
});

const sameId = (a, b) =>
  a !== null &&
  a !== undefined &&
  a !== "" &&
  b !== null &&
  b !== undefined &&
  b !== "" &&
  String(a) === String(b);

const isAdviserRole = (role) =>
  String(role || "")
    .trim()
    .toLowerCase() === "adviser";

export function getProjectPermissions(
  user,
  project,
  members = []
) {
  const activeMembers = members.filter(
    (member) => member.active !== false
  );

  const registeredMembers = activeMembers.filter(
    (member) => member.registered && member.userId
  );

  const currentMember =
    registeredMembers.find((member) =>
      sameId(member.userId, user?.id)
    ) || null;

  const isOwner = Boolean(
    user && sameId(project?.ownerId, user.id)
  );

  const isMember = Boolean(currentMember);

  const canAccess = Boolean(
    project &&
    !project.archived &&
    (isOwner || isMember)
  );

  // Account-level permissions

  const isAdviser = isAdviserRole(user?.role);

  const isStudent =
    String(user?.role || "")
      .trim()
      .toLowerCase() === "student";

  const canModifyWork = canAccess && isStudent;

  const canManage = canModifyWork && isOwner;

  const registeredAdvisers =
    registeredMembers.filter((member) =>
      isAdviserRole(member.accountRole)
    );

  const hasRegisteredAdviser =
    registeredAdvisers.length > 0 ||
    Boolean(currentMember && isAdviser);

  const canReviewAsAdviser = Boolean(
    canAccess &&
    isMember &&
    isAdviser &&
    !isOwner
  );

  const canRecordExternalReview = Boolean(
    canAccess &&
    isOwner &&
    isStudent &&
    !hasRegisteredAdviser
  );

  const canReviewSubmission =
    canReviewAsAdviser ||
    canRecordExternalReview;

  const reviewSource = canReviewAsAdviser
    ? REVIEW_SOURCES.REGISTERED_ADVISER
    : canRecordExternalReview
      ? REVIEW_SOURCES.EXTERNAL_ADVISER
      : null;

  // Submission permissions

  const canSubmitWork = Boolean(canModifyWork);

  const canSubmitComponent = (component) => {
    if (
      !canSubmitWork ||
      !component ||
      component.archived
    ) {
      return false;
    }

    if (component.status === "Pending") {
      return true;
    }

    if (component.status === "For Revision") {
      return Number(component.openTaskCount || 0) === 0;
    }

    return false;
  };

  // Review permissions

  const getAllowedReviewStatuses = (component) => {
    if (
      !canReviewSubmission ||
      !component ||
      component.archived
    ) {
      return [];
    }

    const status = component.status;

    const unfinished =
      Number(component.openTaskCount || 0);

    const allowed = [];

    if (
      status === "Submitted" ||
      status === "Resubmitted"
    ) {
      allowed.push("Under Review");
      allowed.push("For Revision");

      if (unfinished === 0) {
        allowed.push("Approved");
      }
    }

    if (status === "Under Review") {
      allowed.push("For Revision");

      if (unfinished === 0) {
        allowed.push("Approved");
      }
    }

    return allowed;
  };

  const canReviewComponent = (component) =>
    getAllowedReviewStatuses(component).length > 0;

  // Task assignment permissions

  const assignableMembers = !canModifyWork
    ? []
    : isOwner
      ? registeredMembers.filter(
          (member) => !isAdviserRole(member.accountRole)
        )
      : currentMember
        ? [currentMember]
        : [];

  const canAssignTaskTo = (memberId) => {
    if (!canModifyWork) {
      return false;
    }

    if (
      memberId === "" ||
      memberId === null ||
      memberId === undefined
    ) {
      return isOwner;
    }

    return assignableMembers.some((member) =>
      sameId(member.id, memberId)
    );
  };

  const canUpdateTask = (task) =>
    Boolean(
      canModifyWork &&
      task &&
      (
        isOwner ||
        (
          currentMember &&
          sameId(task.assignee, currentMember.id)
        )
      )
    );

  // Team management permissions

  const canRemoveMember = (member) =>
    Boolean(
      canManage &&
      member &&
      !member.owner &&
      !sameId(member.userId, project?.ownerId)
    );

  const canRequestClarification = canModifyWork;

  const canReviseFeedback = (feedback) => {
    if (!canAccess || !feedback || feedback.archived) {
      return false;
    }

    if (feedback.status === "Superseded") {
      return false;
    }

    if (
      feedback.projectId &&
      !sameId(feedback.projectId, project?.id)
    ) {
      return false;
    }

    const clarification =
      String(feedback.type || "").toLowerCase() ===
      "clarification";

    const official = isAdviserRole(
      feedback.recordedByRole
    );

    const sameAuthor = sameId(
      feedback.recordedByUserId,
      user?.id
    );

    if (clarification) {
      return isStudent && sameAuthor;
    }

    if (official) {
      return sameAuthor;
    }

    return true;
  };

  // Permission contract

  return {
    isOwner,
    isMember,
    isAdviser,
    isStudent,
    canModifyWork,
    canAccess,
    currentMember,

    registeredMembers,
    assignableMembers,
    registeredAdvisers,
    hasRegisteredAdviser,

    canManageProject: canManage,
    canArchiveProject: canManage,

    canManageMembers: canManage,
    canManageResponsibilities: canManage,

    canCreateComponent: canModifyWork,
    canEditComponent: canModifyWork,
    canArchiveComponent: canManage,

    canRecordFeedback: canAccess,
    canRequestClarification,
    canReviseFeedback,
    canRecordRevision: canModifyWork,

    canCreateTask: canModifyWork,
    canDeleteTask: canManage,
    canAssignOthers: canManage,

    canSubmitWork,
    canSubmitComponent,

    canReviewAsAdviser,
    canRecordExternalReview,
    canReviewSubmission,
    canReviewComponent,

    reviewSource,
    getAllowedReviewStatuses,

    defaultAssignee: !canModifyWork || isOwner
      ? ""
      : currentMember?.id || "",

    canAssignTaskTo,
    canUpdateTask,
    canRemoveMember,
  };
}
