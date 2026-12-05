import { describe, expect, it } from "vitest";

import {
  getProjectPermissions,
  REVIEW_SOURCES,
} from "../utils/projectPermissions";

import {
  getSidebar,
  getPageMeta,
} from "../config/navigation";

const OWNER = {
  id: "1",
  fullName: "Project Leader",
  role: "student",
};

const STUDENT = {
  id: "2",
  fullName: "Student Member",
  role: "student",
};

const INSTRUCTOR = {
  id: "3",
  fullName: "Academic Instructor",
  role: "adviser",
};

const OTHER_INSTRUCTOR = {
  id: "4",
  fullName: "Second Instructor",
  role: "adviser",
};

const OUTSIDER = {
  id: "5",
  fullName: "External Student",
  role: "student",
};

const PROJECT = {
  id: "101",
  title: "Academic Research Project",
  ownerId: OWNER.id,
  archived: false,
};

function membership(user, id, role, owner = false) {
  return {
    id,
    userId: user.id,
    name: user.fullName,
    role,
    accountRole: user.role,
    registered: true,
    active: true,
    owner,
  };
}

const OWNER_MEMBER = membership(
  OWNER,
  "201",
  "Team Leader",
  true
);

const STUDENT_MEMBER = membership(
  STUDENT,
  "202",
  "Researcher"
);

const INSTRUCTOR_MEMBER = membership(
  INSTRUCTOR,
  "203",
  "Instructor"
);

const OTHER_INSTRUCTOR_MEMBER = membership(
  OTHER_INSTRUCTOR,
  "204",
  "Instructor"
);

const MEMBERS = [
  OWNER_MEMBER,
  STUDENT_MEMBER,
  INSTRUCTOR_MEMBER,
  OTHER_INSTRUCTOR_MEMBER,
];

const STUDENT_MEMBERS = [
  OWNER_MEMBER,
  STUDENT_MEMBER,
];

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

const OFFICIAL_FEEDBACK = {
  id: "301",
  projectId: PROJECT.id,
  type: "feedback",
  status: "Open",
  author: INSTRUCTOR.fullName,
  recordedByUserId: INSTRUCTOR.id,
  recordedByRole: "adviser",
  text: "Improve the research methodology.",
};

const EXTERNAL_FEEDBACK = {
  ...OFFICIAL_FEEDBACK,
  id: "302",
  recordedByUserId: OWNER.id,
  recordedByRole: "student",
};

const CLARIFICATION = {
  id: "303",
  projectId: PROJECT.id,
  type: "clarification",
  status: "Open",
  recordedByUserId: STUDENT.id,
  recordedByRole: "student",
  text: "Which methodology should we use?",
};

const STUDENT_TASK = {
  id: "401",
  assignee: STUDENT_MEMBER.id,
  status: "In Progress",
};

const OWNER_TASK = {
  id: "402",
  assignee: OWNER_MEMBER.id,
  status: "To Do",
};

const SUBMITTED_SECTION = {
  id: "501",
  name: "Chapter 3",
  status: "Submitted",
  openTaskCount: 0,
  archived: false,
};

const sidebarItems = (options) =>
  getSidebar(options).flatMap(
    (group) => group.items
  );

const sidebarLabels = (options) =>
  sidebarItems(options).map(
    (item) => item.label
  );

const sidebarPaths = (options) =>
  sidebarItems(options).map(
    (item) => item.to
  );

describe("role-specific workspace navigation", () => {
  it("shows project settings to the leader", () => {
    expect(
      sidebarPaths({
        hasProject: true,
        role: "student",
        canManageProject: true,
      })
    ).toContain("/dashboard/project-settings");
  });

  it("hides project settings from ordinary students", () => {
    expect(
      sidebarPaths({
        hasProject: true,
        role: "student",
        canManageProject: false,
      })
    ).not.toContain("/dashboard/project-settings");
  });

  it("provides read-only project information navigation to instructors", () => {
    const options = {
      hasProject: true,
      role: "adviser",
      canManageProject: false,
    };

    expect(sidebarPaths(options))
      .toContain("/dashboard/project-settings");

    expect(sidebarLabels(options))
      .toContain("Project Information");

    expect(sidebarLabels(options))
      .not.toContain("Project Settings");

    expect(permissionsFor(INSTRUCTOR).canManageProject)
      .toBe(false);
  });

  it("provides student workspace navigation", () => {
    const labels = sidebarLabels({
      hasProject: true,
      role: "student",
      canManageProject: true,
    });

    expect(labels).toEqual([
      "Dashboard",
      "Project Sections",
      "Next Actions",
      "Team Members",
      "Project Settings",
    ]);

    expect(labels).not.toContain("Feedback");
    expect(labels).not.toContain("Submissions");
  });

  it("provides instructor supervision navigation", () => {
    const labels = sidebarLabels({
      hasProject: true,
      role: "adviser",
    });

    expect(labels).toEqual([
      "Dashboard",
      "Review Queue",
      "Project Sections",
      "Next Actions",
      "Feedback",
      "Resources",
      "Activity & History",
      "Team Members",
      "Project Information",
    ]);

    expect(labels).not.toContain("Project Settings");
    expect(labels).not.toContain("Submission Reviews");
    expect(labels).not.toContain("Revision Tasks");
  });

  it("opens the awaiting review queue for instructors", () => {
    expect(
      sidebarPaths({
        hasProject: true,
        role: "adviser",
      })
    ).toContain("/dashboard/revisions/awaiting-review");
  });

  it("provides supervised projects on instructor home", () => {
    expect(
      sidebarLabels({
        hasProject: false,
        role: "adviser",
      })
    ).toContain("Home — Supervised Projects");
  });

  it("does not expose project settings on global navigation", () => {
    expect(
      sidebarPaths({
        hasProject: false,
        role: "student",
      })
    ).not.toContain("/dashboard/project-settings");
  });

  it("uses instructor-specific submission page metadata", () => {
    const meta = getPageMeta(
      "revisions",
      "submitted",
      true,
      {
        role: "adviser",
        canManageProject: false,
      }
    );

    expect(meta).not.toBeNull();
    expect(meta.title).toBe("Review Queue");
  });
});

describe("official feedback authorship", () => {
  it("allows the original instructor to revise official feedback", () => {
    expect(
      permissionsFor(INSTRUCTOR)
        .canReviseFeedback(OFFICIAL_FEEDBACK)
    ).toBe(true);
  });

  it("prevents the leader from revising official feedback", () => {
    expect(
      permissionsFor(OWNER)
        .canReviseFeedback(OFFICIAL_FEEDBACK)
    ).toBe(false);
  });

  it("prevents students from revising official feedback", () => {
    expect(
      permissionsFor(STUDENT)
        .canReviseFeedback(OFFICIAL_FEEDBACK)
    ).toBe(false);
  });

  it("prevents another instructor from revising official feedback", () => {
    expect(
      permissionsFor(OTHER_INSTRUCTOR)
        .canReviseFeedback(OFFICIAL_FEEDBACK)
    ).toBe(false);
  });

  it("uses account identity rather than display names", () => {
    const renamedInstructor = {
      ...INSTRUCTOR,
      fullName: "Updated Instructor Name",
    };

    expect(
      permissionsFor(renamedInstructor)
        .canReviseFeedback(OFFICIAL_FEEDBACK)
    ).toBe(true);
  });

  it("rejects another user with the same display name", () => {
    const duplicateName = {
      ...OTHER_INSTRUCTOR,
      fullName: INSTRUCTOR.fullName,
    };

    expect(
      permissionsFor(duplicateName)
        .canReviseFeedback(OFFICIAL_FEEDBACK)
    ).toBe(false);
  });

  it("accepts equivalent numeric and string user IDs", () => {
    expect(
      permissionsFor(INSTRUCTOR)
        .canReviseFeedback({
          ...OFFICIAL_FEEDBACK,
          recordedByUserId: Number(INSTRUCTOR.id),
        })
    ).toBe(true);
  });

  it("rejects official feedback with missing recorder identity", () => {
    expect(
      permissionsFor(INSTRUCTOR)
        .canReviseFeedback({
          ...OFFICIAL_FEEDBACK,
          recordedByUserId: null,
        })
    ).toBe(false);
  });

  it("allows project members to revise externally recorded feedback", () => {
    for (const user of [
      OWNER,
      STUDENT,
      INSTRUCTOR,
    ]) {
      expect(
        permissionsFor(user)
          .canReviseFeedback(EXTERNAL_FEEDBACK)
      ).toBe(true);
    }
  });

  it("rejects revisions to superseded feedback", () => {
    expect(
      permissionsFor(INSTRUCTOR)
        .canReviseFeedback({
          ...OFFICIAL_FEEDBACK,
          status: "Superseded",
        })
    ).toBe(false);
  });

  it("rejects revisions to archived feedback", () => {
    expect(
      permissionsFor(INSTRUCTOR)
        .canReviseFeedback({
          ...OFFICIAL_FEEDBACK,
          archived: true,
        })
    ).toBe(false);
  });

  it("rejects feedback belonging to another project", () => {
    expect(
      permissionsFor(INSTRUCTOR)
        .canReviseFeedback({
          ...OFFICIAL_FEEDBACK,
          projectId: "999",
        })
    ).toBe(false);
  });

  it("rejects feedback revisions by outsiders", () => {
    expect(
      permissionsFor(OUTSIDER)
        .canReviseFeedback(EXTERNAL_FEEDBACK)
    ).toBe(false);
  });
});

describe("clarification permissions", () => {
  it("allows students to request clarification", () => {
    expect(
      permissionsFor(OWNER)
        .canRequestClarification
    ).toBe(true);

    expect(
      permissionsFor(STUDENT)
        .canRequestClarification
    ).toBe(true);
  });

  it("prevents instructors from requesting student clarification", () => {
    expect(
      permissionsFor(INSTRUCTOR)
        .canRequestClarification
    ).toBe(false);
  });

  it("allows the original student to revise their clarification", () => {
    expect(
      permissionsFor(STUDENT)
        .canReviseFeedback(CLARIFICATION)
    ).toBe(true);
  });

  it("prevents leaders from revising another student's clarification", () => {
    expect(
      permissionsFor(OWNER)
        .canReviseFeedback(CLARIFICATION)
    ).toBe(false);
  });

  it("prevents instructors from revising student clarifications", () => {
    expect(
      permissionsFor(INSTRUCTOR)
        .canReviseFeedback(CLARIFICATION)
    ).toBe(false);
  });

  it("rejects clarification revisions without recorder identity", () => {
    expect(
      permissionsFor(STUDENT)
        .canReviseFeedback({
          ...CLARIFICATION,
          recordedByUserId: null,
        })
    ).toBe(false);
  });

  it("prevents outsiders from requesting clarification", () => {
    expect(
      permissionsFor(OUTSIDER)
        .canRequestClarification
    ).toBe(false);
  });

  it("preserves shared feedback access for instructors", () => {
    expect(
      permissionsFor(INSTRUCTOR)
        .canRecordFeedback
    ).toBe(true);
  });
});

describe("student task and team permissions", () => {
  it("excludes instructors from the leader's assignable members", () => {
    const permissions = permissionsFor(OWNER);

    expect(
      permissions.assignableMembers.map(
        (member) => member.id
      )
    ).toEqual([
      OWNER_MEMBER.id,
      STUDENT_MEMBER.id,
    ]);
  });

  it("rejects direct assignment to instructors", () => {
    expect(
      permissionsFor(OWNER)
        .canAssignTaskTo(INSTRUCTOR_MEMBER.id)
    ).toBe(false);
  });

  it("allows ordinary students to assign tasks to themselves", () => {
    expect(
      permissionsFor(STUDENT)
        .canAssignTaskTo(STUDENT_MEMBER.id)
    ).toBe(true);
  });

  it("prevents students from assigning tasks to other members", () => {
    expect(
      permissionsFor(STUDENT)
        .canAssignTaskTo(OWNER_MEMBER.id)
    ).toBe(false);
  });

  it("allows students to update their own tasks", () => {
    expect(
      permissionsFor(STUDENT)
        .canUpdateTask(STUDENT_TASK)
    ).toBe(true);
  });

  it("prevents students from updating another member's tasks", () => {
    expect(
      permissionsFor(STUDENT)
        .canUpdateTask(OWNER_TASK)
    ).toBe(false);
  });

  it("allows instructors to access the project without modifying tasks", () => {
    const permissions = permissionsFor(INSTRUCTOR);

    expect(permissions.canAccess).toBe(true);
    expect(permissions.canCreateTask).toBe(false);
    expect(permissions.canDeleteTask).toBe(false);
    expect(permissions.canAssignOthers).toBe(false);
    expect(permissions.assignableMembers).toEqual([]);

    expect(
      permissions.canUpdateTask(STUDENT_TASK)
    ).toBe(false);
  });

  it("restricts team administration to the leader", () => {
    expect(
      permissionsFor(OWNER).canManageMembers
    ).toBe(true);

    for (const user of [STUDENT, INSTRUCTOR]) {
      const permissions = permissionsFor(user);

      expect(permissions.canManageMembers).toBe(false);
      expect(permissions.canManageResponsibilities).toBe(false);
      expect(permissions.canManageProject).toBe(false);
    }
  });

  it("restricts manual revision recording to students", () => {
    expect(
      permissionsFor(STUDENT).canRecordRevision
    ).toBe(true);

    expect(
      permissionsFor(INSTRUCTOR).canRecordRevision
    ).toBe(false);
  });
});

describe("academic submission and review permissions", () => {
  it("allows the registered instructor to review submitted work", () => {
    const permissions = permissionsFor(INSTRUCTOR);

    expect(
      permissions.canReviewComponent(SUBMITTED_SECTION)
    ).toBe(true);

    expect(permissions.reviewSource).toBe(
      REVIEW_SOURCES.REGISTERED_ADVISER
    );
  });

  it("prevents the leader from recording external reviews when instructors are registered", () => {
    expect(
      permissionsFor(OWNER).canRecordExternalReview
    ).toBe(false);
  });

  it("preserves external review when no instructor is registered", () => {
    const permissions = permissionsFor(
      OWNER,
      PROJECT,
      STUDENT_MEMBERS
    );

    expect(
      permissions.canRecordExternalReview
    ).toBe(true);

    expect(permissions.reviewSource).toBe(
      REVIEW_SOURCES.EXTERNAL_ADVISER
    );
  });

  it("prevents ordinary students from approving submissions", () => {
    expect(
      permissionsFor(STUDENT)
        .getAllowedReviewStatuses(SUBMITTED_SECTION)
    ).toEqual([]);
  });

  it("prevents approval while revision tasks remain unfinished", () => {
    expect(
      permissionsFor(INSTRUCTOR)
        .getAllowedReviewStatuses({
          ...SUBMITTED_SECTION,
          openTaskCount: 2,
        })
    ).not.toContain("Approved");
  });

  it("allows approval when all revision tasks are completed", () => {
    expect(
      permissionsFor(INSTRUCTOR)
        .getAllowedReviewStatuses(SUBMITTED_SECTION)
    ).toContain("Approved");
  });

  it("prevents instructors from submitting student work", () => {
    expect(
      permissionsFor(INSTRUCTOR)
        .canSubmitComponent({
          ...SUBMITTED_SECTION,
          status: "Pending",
        })
    ).toBe(false);
  });

  it("prevents resubmission with unfinished revision tasks", () => {
    expect(
      permissionsFor(STUDENT)
        .canSubmitComponent({
          ...SUBMITTED_SECTION,
          status: "For Revision",
          openTaskCount: 1,
        })
    ).toBe(false);
  });

  it("allows resubmission after revision tasks are completed", () => {
    expect(
      permissionsFor(STUDENT)
        .canSubmitComponent({
          ...SUBMITTED_SECTION,
          status: "For Revision",
          openTaskCount: 0,
        })
    ).toBe(true);
  });

  it("denies permissions for archived projects", () => {
    const permissions = permissionsFor(
      OWNER,
      {
        ...PROJECT,
        archived: true,
      }
    );

    expect(permissions.canAccess).toBe(false);
    expect(permissions.canManageProject).toBe(false);
    expect(permissions.canCreateTask).toBe(false);
    expect(permissions.canRequestClarification).toBe(false);
  });

  it("denies supervision access to inactive instructors", () => {
    const members = MEMBERS.map((member) =>
      member.id === INSTRUCTOR_MEMBER.id
        ? { ...member, active: false }
        : member
    );

    const permissions = permissionsFor(
      INSTRUCTOR,
      PROJECT,
      members
    );

    expect(permissions.canAccess).toBe(false);
    expect(permissions.canReviewSubmission).toBe(false);
  });
});