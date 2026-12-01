
import {
  describe,
  expect,
  it,
} from "vitest";

import {
  ACADEMIC_ROLES,
  TASK_STATUSES,
  TASK_PRIORITIES,
  getProjectPermissions,
} from "../utils/projectPermissions";

/* ==========================================
   TEST DATA
========================================== */

const OWNER = {
  id: 7,
  fullName: "Ana Reyes",
  email: "ana@x.ph",
  role: "student",
};

const MEMBER = {
  id: 8,
  fullName: "Ken Santos",
  email: "ken@example.com",
  role: "student",
};

const OUTSIDER = {
  id: 99,
  fullName: "External Student",
  email: "outsider@example.com",
  role: "student",
};

const PROJECT = {
  id: 101,
  title: "Academic Project",
  ownerId: OWNER.id,
};

const OWNER_MEMBERSHIP = {
  id: 201,
  userId: OWNER.id,
  name: OWNER.fullName,
  email: OWNER.email,
  role: "Team Leader",
  registered: true,
  active: true,
  owner: true,
};

const MEMBER_MEMBERSHIP = {
  id: 202,
  userId: MEMBER.id,
  name: MEMBER.fullName,
  email: MEMBER.email,
  role: "Developer",
  registered: true,
  active: true,
  owner: false,
};

const OTHER_MEMBERSHIP = {
  id: 203,
  userId: 9,
  name: "Maria Cruz",
  email: "maria@example.com",
  role: "Researcher",
  registered: true,
  active: true,
  owner: false,
};

const LEGACY_MEMBERSHIP = {
  id: 204,
  userId: null,
  name: "Legacy Member",
  email: null,
  role: "Member",
  registered: false,
  active: true,
  owner: false,
};

const INACTIVE_MEMBERSHIP = {
  id: 205,
  userId: 10,
  name: "Former Member",
  email: "former@example.com",
  role: "Tester",
  registered: true,
  active: false,
  owner: false,
};

const MEMBERS = [
  OWNER_MEMBERSHIP,
  MEMBER_MEMBERSHIP,
  OTHER_MEMBERSHIP,
  LEGACY_MEMBERSHIP,
  INACTIVE_MEMBERSHIP,
];

const OWNER_TASK = {
  id: 301,
  title: "Review documentation",
  assignee: OWNER_MEMBERSHIP.id,
  status: "To Do",
};

const MEMBER_TASK = {
  id: 302,
  title: "Implement authentication",
  assignee: MEMBER_MEMBERSHIP.id,
  status: "In Progress",
};

const OTHER_TASK = {
  id: 303,
  title: "Review related literature",
  assignee: OTHER_MEMBERSHIP.id,
  status: "To Do",
};

const UNASSIGNED_TASK = {
  id: 304,
  title: "Prepare presentation",
  assignee: null,
  status: "To Do",
};

const LEGACY_TASK = {
  id: 305,
  title: "Review historical changes",
  assignee: LEGACY_MEMBERSHIP.id,
  status: "To Do",
};

const permissionsFor = (
  user,
  project = PROJECT,
  members = MEMBERS
) =>
  getProjectPermissions(
    user,
    project,
    members
  );

/* ==========================================
   CONSTANTS AND SUPPORTED VALUES
========================================== */

describe("project permission constants", () => {
  it("provides standard academic roles", () => {
    expect(ACADEMIC_ROLES).toContain(
      "Team Leader"
    );

    expect(ACADEMIC_ROLES).toContain(
      "Developer"
    );

    expect(ACADEMIC_ROLES).toContain(
      "Researcher"
    );

    expect(ACADEMIC_ROLES).toContain(
      "Member"
    );
  });

  it("does not expose privileged system roles as academic roles", () => {
    const roles = ACADEMIC_ROLES.map(
      (role) => role.toLowerCase()
    );

    expect(roles).not.toContain("admin");
    expect(roles).not.toContain("owner");
    expect(roles).not.toContain("adviser");
    expect(roles).not.toContain("instructor");
  });

  it("provides the supported task statuses", () => {
    expect(TASK_STATUSES).toEqual([
      "To Do",
      "In Progress",
      "Needs Clarification",
      "Done",
    ]);
  });

  it("provides the supported task priorities", () => {
    expect(TASK_PRIORITIES).toEqual([
      "Low",
      "Medium",
      "High",
      "Urgent",
    ]);
  });

  it("keeps shared constants immutable", () => {
    expect(
      Object.isFrozen(ACADEMIC_ROLES)
    ).toBe(true);

    expect(
      Object.isFrozen(TASK_STATUSES)
    ).toBe(true);

    expect(
      Object.isFrozen(TASK_PRIORITIES)
    ).toBe(true);
  });
});

/* ==========================================
   PROJECT OWNER PERMISSIONS
========================================== */

describe("project owner permissions", () => {
  it("recognizes the actual project owner", () => {
    const permissions =
      permissionsFor(OWNER);

    expect(permissions.isOwner).toBe(true);
    expect(permissions.isMember).toBe(true);
    expect(permissions.canAccess).toBe(true);

    expect(
      permissions.currentMember
    ).toEqual(OWNER_MEMBERSHIP);
  });

  it("allows the owner to manage and archive the project", () => {
    const permissions =
      permissionsFor(OWNER);

    expect(
      permissions.canManageProject
    ).toBe(true);

    expect(
      permissions.canArchiveProject
    ).toBe(true);
  });

  it("allows the owner to manage memberships and responsibilities", () => {
    const permissions =
      permissionsFor(OWNER);

    expect(
      permissions.canManageMembers
    ).toBe(true);

    expect(
      permissions.canManageResponsibilities
    ).toBe(true);
  });

  it("allows the owner to create, edit and archive project sections", () => {
    const permissions =
      permissionsFor(OWNER);

    expect(
      permissions.canCreateComponent
    ).toBe(true);

    expect(
      permissions.canEditComponent
    ).toBe(true);

    expect(
      permissions.canArchiveComponent
    ).toBe(true);
  });

  it("allows the owner to record feedback and revisions", () => {
    const permissions =
      permissionsFor(OWNER);

    expect(
      permissions.canRecordFeedback
    ).toBe(true);

    expect(
      permissions.canRecordRevision
    ).toBe(true);
  });

  it("allows the owner to manage tasks", () => {
    const permissions =
      permissionsFor(OWNER);

    expect(
      permissions.canCreateTask
    ).toBe(true);

    expect(
      permissions.canDeleteTask
    ).toBe(true);

    expect(
      permissions.canAssignOthers
    ).toBe(true);
  });

  it("allows the owner to assign tasks to active registered members", () => {
    const permissions =
      permissionsFor(OWNER);

    expect(
      permissions.canAssignTaskTo(
        OWNER_MEMBERSHIP.id
      )
    ).toBe(true);

    expect(
      permissions.canAssignTaskTo(
        MEMBER_MEMBERSHIP.id
      )
    ).toBe(true);

    expect(
      permissions.canAssignTaskTo(
        OTHER_MEMBERSHIP.id
      )
    ).toBe(true);
  });

  it("allows the owner to leave tasks unassigned", () => {
    const permissions =
      permissionsFor(OWNER);

    expect(
      permissions.defaultAssignee
    ).toBe("");

    expect(
      permissions.canAssignTaskTo("")
    ).toBe(true);

    expect(
      permissions.canAssignTaskTo(null)
    ).toBe(true);

    expect(
      permissions.canAssignTaskTo(undefined)
    ).toBe(true);
  });

  it("rejects assignments to inactive, legacy and unknown memberships", () => {
    const permissions =
      permissionsFor(OWNER);

    expect(
      permissions.canAssignTaskTo(
        LEGACY_MEMBERSHIP.id
      )
    ).toBe(false);

    expect(
      permissions.canAssignTaskTo(
        INACTIVE_MEMBERSHIP.id
      )
    ).toBe(false);

    expect(
      permissions.canAssignTaskTo(9999)
    ).toBe(false);
  });

  it("allows the owner to update assigned and unassigned tasks", () => {
    const permissions =
      permissionsFor(OWNER);

    expect(
      permissions.canUpdateTask(OWNER_TASK)
    ).toBe(true);

    expect(
      permissions.canUpdateTask(MEMBER_TASK)
    ).toBe(true);

    expect(
      permissions.canUpdateTask(OTHER_TASK)
    ).toBe(true);

    expect(
      permissions.canUpdateTask(UNASSIGNED_TASK)
    ).toBe(true);
  });

  it("allows the owner to manage existing legacy task assignments", () => {
    const permissions =
      permissionsFor(OWNER);

    expect(
      permissions.canUpdateTask(LEGACY_TASK)
    ).toBe(true);
  });

  it("prevents the owner from removing their own membership", () => {
    const permissions =
      permissionsFor(OWNER);

    expect(
      permissions.canRemoveMember(
        OWNER_MEMBERSHIP
      )
    ).toBe(false);
  });

  it("protects the owner even when the membership owner flag is missing", () => {
    const permissions =
      permissionsFor(OWNER);

    expect(
      permissions.canRemoveMember({
        ...OWNER_MEMBERSHIP,
        owner: false,
      })
    ).toBe(false);
  });

  it("allows the owner to manage removal of ordinary and legacy memberships", () => {
    const permissions =
      permissionsFor(OWNER);

    expect(
      permissions.canRemoveMember(
        MEMBER_MEMBERSHIP
      )
    ).toBe(true);

    expect(
      permissions.canRemoveMember(
        LEGACY_MEMBERSHIP
      )
    ).toBe(true);
  });
});

/* ==========================================
   ORDINARY PROJECT MEMBER PERMISSIONS
========================================== */

describe("ordinary project member permissions", () => {
  it("recognizes an active registered project member", () => {
    const permissions =
      permissionsFor(MEMBER);

    expect(permissions.isOwner).toBe(false);
    expect(permissions.isMember).toBe(true);
    expect(permissions.canAccess).toBe(true);

    expect(
      permissions.currentMember
    ).toEqual(MEMBER_MEMBERSHIP);
  });

  it("prevents ordinary members from managing project settings or archiving projects", () => {
    const permissions =
      permissionsFor(MEMBER);

    expect(
      permissions.canManageProject
    ).toBe(false);

    expect(
      permissions.canArchiveProject
    ).toBe(false);
  });

  it("prevents ordinary members from managing memberships and responsibilities", () => {
    const permissions =
      permissionsFor(MEMBER);

    expect(
      permissions.canManageMembers
    ).toBe(false);

    expect(
      permissions.canManageResponsibilities
    ).toBe(false);
  });

  it("allows members to create and edit sections but not archive them", () => {
    const permissions =
      permissionsFor(MEMBER);

    expect(
      permissions.canCreateComponent
    ).toBe(true);

    expect(
      permissions.canEditComponent
    ).toBe(true);

    expect(
      permissions.canArchiveComponent
    ).toBe(false);
  });

  it("allows members to record feedback and revisions", () => {
    const permissions =
      permissionsFor(MEMBER);

    expect(
      permissions.canRecordFeedback
    ).toBe(true);

    expect(
      permissions.canRecordRevision
    ).toBe(true);
  });

  it("allows members to create tasks but not delete tasks", () => {
    const permissions =
      permissionsFor(MEMBER);

    expect(
      permissions.canCreateTask
    ).toBe(true);

    expect(
      permissions.canDeleteTask
    ).toBe(false);
  });

  it("defaults task assignment to the current membership", () => {
    const permissions =
      permissionsFor(MEMBER);

    expect(
      permissions.defaultAssignee
    ).toBe(MEMBER_MEMBERSHIP.id);
  });

  it("only lists the current membership as assignable", () => {
    const permissions =
      permissionsFor(MEMBER);

    expect(
      permissions.assignableMembers
    ).toEqual([MEMBER_MEMBERSHIP]);
  });

  it("allows members to assign tasks to themselves", () => {
    const permissions =
      permissionsFor(MEMBER);

    expect(
      permissions.canAssignTaskTo(
        MEMBER_MEMBERSHIP.id
      )
    ).toBe(true);
  });

  it("prevents members from assigning tasks to other people", () => {
    const permissions =
      permissionsFor(MEMBER);

    expect(
      permissions.canAssignOthers
    ).toBe(false);

    expect(
      permissions.canAssignTaskTo(
        OWNER_MEMBERSHIP.id
      )
    ).toBe(false);

    expect(
      permissions.canAssignTaskTo(
        OTHER_MEMBERSHIP.id
      )
    ).toBe(false);
  });

  it("prevents members from creating unassigned tasks", () => {
    const permissions =
      permissionsFor(MEMBER);

    expect(
      permissions.canAssignTaskTo("")
    ).toBe(false);

    expect(
      permissions.canAssignTaskTo(null)
    ).toBe(false);

    expect(
      permissions.canAssignTaskTo(undefined)
    ).toBe(false);
  });

  it("allows members to update their own assigned tasks", () => {
    const permissions =
      permissionsFor(MEMBER);

    expect(
      permissions.canUpdateTask(MEMBER_TASK)
    ).toBe(true);
  });

  it("prevents members from updating other members' tasks", () => {
    const permissions =
      permissionsFor(MEMBER);

    expect(
      permissions.canUpdateTask(OWNER_TASK)
    ).toBe(false);

    expect(
      permissions.canUpdateTask(OTHER_TASK)
    ).toBe(false);
  });

  it("prevents members from updating unassigned tasks", () => {
    const permissions =
      permissionsFor(MEMBER);

    expect(
      permissions.canUpdateTask(
        UNASSIGNED_TASK
      )
    ).toBe(false);
  });

  it("prevents members from updating legacy member tasks", () => {
    const permissions =
      permissionsFor(MEMBER);

    expect(
      permissions.canUpdateTask(LEGACY_TASK)
    ).toBe(false);
  });

  it("prevents ordinary members from removing any membership", () => {
    const permissions =
      permissionsFor(MEMBER);

    for (const membership of MEMBERS) {
      expect(
        permissions.canRemoveMember(
          membership
        )
      ).toBe(false);
    }
  });
});

/* ==========================================
   REGISTERED MEMBERSHIP FILTERING
========================================== */

describe("registered membership filtering", () => {
  it("includes active registered members only", () => {
    const permissions =
      permissionsFor(OWNER);

    expect(
      permissions.registeredMembers
    ).toEqual([
      OWNER_MEMBERSHIP,
      MEMBER_MEMBERSHIP,
      OTHER_MEMBERSHIP,
    ]);
  });

  it("excludes legacy memberships from assignment options", () => {
    const permissions =
      permissionsFor(OWNER);

    expect(
      permissions.assignableMembers
    ).not.toContain(LEGACY_MEMBERSHIP);
  });

  it("excludes inactive memberships from assignment options", () => {
    const permissions =
      permissionsFor(OWNER);

    expect(
      permissions.assignableMembers
    ).not.toContain(INACTIVE_MEMBERSHIP);
  });

  it("rejects registered flags without an associated user account", () => {
    const invalidMembership = {
      id: 999,
      userId: null,
      registered: true,
      active: true,
    };

    const permissions =
      permissionsFor(
        OWNER,
        PROJECT,
        [...MEMBERS, invalidMembership]
      );

    expect(
      permissions.registeredMembers
    ).not.toContain(invalidMembership);

    expect(
      permissions.canAssignTaskTo(999)
    ).toBe(false);
  });

  it("does not recognize an inactive user as a project member", () => {
    const inactiveUser = {
      id: INACTIVE_MEMBERSHIP.userId,
      role: "student",
    };

    const permissions =
      permissionsFor(inactiveUser);

    expect(permissions.isMember).toBe(false);
    expect(permissions.canAccess).toBe(false);

    expect(
      permissions.currentMember
    ).toBeNull();
  });

  it("does not recognize a membership that is not registered", () => {
    const permissions =
      permissionsFor(
        MEMBER,
        PROJECT,
        [
          OWNER_MEMBERSHIP,
          {
            ...MEMBER_MEMBERSHIP,
            registered: false,
          },
        ]
      );

    expect(permissions.isMember).toBe(false);
    expect(permissions.canAccess).toBe(false);
  });
});

/* ==========================================
   OUTSIDER AND UNAUTHENTICATED ACCESS
========================================== */

describe("unauthorized project access", () => {
  const restrictedFlags = [
    "canManageProject",
    "canArchiveProject",
    "canManageMembers",
    "canManageResponsibilities",
    "canCreateComponent",
    "canEditComponent",
    "canArchiveComponent",
    "canRecordFeedback",
    "canRecordRevision",
    "canCreateTask",
    "canDeleteTask",
    "canAssignOthers",
  ];

  it("does not grant access to an unrelated registered account", () => {
    const permissions =
      permissionsFor(OUTSIDER);

    expect(permissions.isOwner).toBe(false);
    expect(permissions.isMember).toBe(false);
    expect(permissions.canAccess).toBe(false);

    expect(
      permissions.currentMember
    ).toBeNull();
  });

  it("denies every privileged action to an outsider", () => {
    const permissions =
      permissionsFor(OUTSIDER);

    for (const flag of restrictedFlags) {
      expect(permissions[flag]).toBe(false);
    }
  });

  it("denies every privileged action to an unauthenticated user", () => {
    const permissions =
      permissionsFor(null);

    expect(permissions.canAccess).toBe(false);

    for (const flag of restrictedFlags) {
      expect(permissions[flag]).toBe(false);
    }
  });

  it("prevents outsiders from assigning tasks", () => {
    const permissions =
      permissionsFor(OUTSIDER);

    expect(
      permissions.assignableMembers
    ).toEqual([]);

    expect(
      permissions.canAssignTaskTo(
        MEMBER_MEMBERSHIP.id
      )
    ).toBe(false);

    expect(
      permissions.canAssignTaskTo(null)
    ).toBe(false);
  });

  it("prevents outsiders from updating tasks", () => {
    const permissions =
      permissionsFor(OUTSIDER);

    expect(
      permissions.canUpdateTask(OWNER_TASK)
    ).toBe(false);

    expect(
      permissions.canUpdateTask(MEMBER_TASK)
    ).toBe(false);
  });

  it("prevents outsiders from removing memberships", () => {
    const permissions =
      permissionsFor(OUTSIDER);

    expect(
      permissions.canRemoveMember(
        MEMBER_MEMBERSHIP
      )
    ).toBe(false);
  });

  it("denies access when there is no selected project or membership", () => {
    const permissions =
      permissionsFor(
        MEMBER,
        null,
        []
      );

    expect(permissions.isOwner).toBe(false);
    expect(permissions.isMember).toBe(false);
    expect(permissions.canAccess).toBe(false);
  });
});

/* ==========================================
   ACADEMIC ROLES VS ACTUAL AUTHORIZATION
========================================== */

describe("academic role isolation", () => {
  it("does not grant ownership based on the Team Leader role", () => {
    const permissions =
      permissionsFor(
        MEMBER,
        PROJECT,
        [
          OWNER_MEMBERSHIP,
          {
            ...MEMBER_MEMBERSHIP,
            role: "Team Leader",
          },
        ]
      );

    expect(permissions.isOwner).toBe(false);

    expect(
      permissions.canManageProject
    ).toBe(false);

    expect(
      permissions.canManageMembers
    ).toBe(false);
  });

  it("does not grant ownership based on a custom academic role", () => {
    const permissions =
      permissionsFor(
        MEMBER,
        PROJECT,
        [
          OWNER_MEMBERSHIP,
          {
            ...MEMBER_MEMBERSHIP,
            role: "Project Owner",
          },
        ]
      );

    expect(permissions.isOwner).toBe(false);

    expect(
      permissions.canAssignOthers
    ).toBe(false);
  });

  it("does not grant ownership based on a membership owner flag", () => {
    const permissions =
      permissionsFor(
        MEMBER,
        PROJECT,
        [
          OWNER_MEMBERSHIP,
          {
            ...MEMBER_MEMBERSHIP,
            owner: true,
          },
        ]
      );

    expect(permissions.isOwner).toBe(false);

    expect(
      permissions.canManageMembers
    ).toBe(false);
  });

  it("retains actual ownership regardless of the academic role", () => {
    const permissions =
      permissionsFor(
        OWNER,
        PROJECT,
        [
          {
            ...OWNER_MEMBERSHIP,
            role: "Developer",
          },
          MEMBER_MEMBERSHIP,
        ]
      );

    expect(permissions.isOwner).toBe(true);

    expect(
      permissions.canManageProject
    ).toBe(true);
  });

  it("does not grant an unrelated adviser automatic project access", () => {
    const permissions =
      permissionsFor({
        id: 888,
        role: "adviser",
      });

    expect(permissions.isOwner).toBe(false);
    expect(permissions.canAccess).toBe(false);
  });
});

/* ==========================================
   IDENTIFIER NORMALIZATION
========================================== */

describe("permission identifier normalization", () => {
  it("recognizes ownership with string and numeric IDs", () => {
    const permissions =
      permissionsFor(
        {
          ...OWNER,
          id: String(OWNER.id),
        },
        PROJECT,
        MEMBERS
      );

    expect(permissions.isOwner).toBe(true);
    expect(permissions.isMember).toBe(true);
  });

  it("recognizes registered membership with string user IDs", () => {
    const permissions =
      permissionsFor(
        MEMBER,
        PROJECT,
        [
          OWNER_MEMBERSHIP,
          {
            ...MEMBER_MEMBERSHIP,
            userId: String(MEMBER.id),
          },
        ]
      );

    expect(permissions.isMember).toBe(true);
    expect(permissions.canAccess).toBe(true);
  });

  it("accepts string membership IDs for valid assignments", () => {
    const permissions =
      permissionsFor(MEMBER);

    expect(
      permissions.canAssignTaskTo(
        String(MEMBER_MEMBERSHIP.id)
      )
    ).toBe(true);
  });

  it("recognizes assigned tasks with string membership IDs", () => {
    const permissions =
      permissionsFor(MEMBER);

    expect(
      permissions.canUpdateTask({
        ...MEMBER_TASK,
        assignee: String(
          MEMBER_MEMBERSHIP.id
        ),
      })
    ).toBe(true);
  });

  it("does not confuse user account IDs with membership IDs", () => {
    const permissions =
      permissionsFor(MEMBER);

    expect(
      permissions.canAssignTaskTo(
        MEMBER.id
      )
    ).toBe(false);

    expect(
      permissions.canUpdateTask({
        ...MEMBER_TASK,
        assignee: MEMBER.id,
      })
    ).toBe(false);
  });

  it("does not treat missing identifiers as matching identities", () => {
    const permissions =
      permissionsFor(
        { id: null },
        { ownerId: null },
        []
      );

    expect(permissions.isOwner).toBe(false);
    expect(permissions.isMember).toBe(false);
    expect(permissions.canAccess).toBe(false);
  });
});

/* ==========================================
   INVALID INPUT SAFETY
========================================== */

describe("permission input safety", () => {
  it("handles an omitted members array", () => {
    const permissions =
      getProjectPermissions(
        OUTSIDER,
        PROJECT
      );

    expect(
      permissions.registeredMembers
    ).toEqual([]);

    expect(permissions.canAccess).toBe(false);
  });

  it("handles an empty members array", () => {
    const permissions =
      getProjectPermissions(
        MEMBER,
        PROJECT,
        []
      );

    expect(
      permissions.currentMember
    ).toBeNull();

    expect(permissions.canAccess).toBe(false);
  });

  it("rejects missing task objects", () => {
    const permissions =
      permissionsFor(OWNER);

    expect(
      permissions.canUpdateTask(null)
    ).toBe(false);

    expect(
      permissions.canUpdateTask(undefined)
    ).toBe(false);
  });

  it("rejects missing membership objects", () => {
    const permissions =
      permissionsFor(OWNER);

    expect(
      permissions.canRemoveMember(null)
    ).toBe(false);

    expect(
      permissions.canRemoveMember(undefined)
    ).toBe(false);
  });

  it("does not mutate the supplied membership data", () => {
    const members = MEMBERS.map(
      (member) => ({ ...member })
    );

    const original = JSON.stringify(members);

    getProjectPermissions(
      OWNER,
      PROJECT,
      members
    );

    getProjectPermissions(
      MEMBER,
      PROJECT,
      members
    );

    expect(
      JSON.stringify(members)
    ).toBe(original);
  });
});
        