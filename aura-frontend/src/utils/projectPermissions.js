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

  const canAccess = isOwner || isMember;

  // ==========================================
  // ACCOUNT-LEVEL ADVISER PERMISSIONS
  // ==========================================

  const isAdviser = isAdviserRole(user?.role);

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
    !isAdviser &&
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

  const canSubmitWork = Boolean(
    canAccess && !isAdviser
  );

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

  // ==========================================
  // EXISTING TASK ASSIGNMENT PERMISSIONS
  // ==========================================

  const assignableMembers = isOwner
    ? registeredMembers
    : currentMember
      ? [currentMember]
      : [];

  const canAssignTaskTo = (memberId) => {
    if (!canAccess) return false;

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
      task &&
      (
        isOwner ||
        (
          currentMember &&
          sameId(task.assignee, currentMember.id)
        )
      )
    );

  const canRemoveMember = (member) =>
    Boolean(
      isOwner &&
      member &&
      !member.owner &&
      !sameId(member.userId, project?.ownerId)
    );

  // ==========================================
  // PERMISSION CONTRACT
  // ==========================================

  return {
    isOwner,
    isMember,
    isAdviser,
    canAccess,
    currentMember,

    registeredMembers,
    assignableMembers,
    registeredAdvisers,
    hasRegisteredAdviser,

    canManageProject: isOwner,
    canArchiveProject: isOwner,

    canManageMembers: isOwner,
    canManageResponsibilities: isOwner,

    canCreateComponent: canAccess,
    canEditComponent: canAccess,
    canArchiveComponent: isOwner,

    canRecordFeedback: canAccess,
    canRecordRevision: canAccess,

    canCreateTask: canAccess,
    canDeleteTask: isOwner,
    canAssignOthers: isOwner,

    canSubmitWork,
    canSubmitComponent,

    canReviewAsAdviser,
    canRecordExternalReview,
    canReviewSubmission,
    canReviewComponent,

    reviewSource,
    getAllowedReviewStatuses,

    defaultAssignee: isOwner
      ? ""
      : currentMember?.id || "",

    canAssignTaskTo,
    canUpdateTask,
    canRemoveMember,
  };
}