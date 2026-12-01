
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

const sameId = (a, b) =>
  a !== null &&
  a !== undefined &&
  a !== "" &&
  b !== null &&
  b !== undefined &&
  b !== "" &&
  String(a) === String(b);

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

  return {
    isOwner,
    isMember,
    canAccess,
    currentMember,

    registeredMembers,
    assignableMembers,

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

    defaultAssignee: isOwner
      ? ""
      : currentMember?.id || "",

    canAssignTaskTo,
    canUpdateTask,
    canRemoveMember,
  };
}
