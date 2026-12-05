
/* ==========================================
   AURA NAVIGATION CONFIGURATION
========================================== */

const SYSTEM_GROUP = {
  group: "System",
  sections: [
    {
      id: "account",
      label: "Account",
      views: [],
    },
    {
      id: "notifications",
      label: "Notifications",
      views: [
        { id: "new-feedback", label: "New Feedback" },
        { id: "reminders", label: "Revision Reminders" },
        { id: "deadlines", label: "Upcoming Deadlines" },
        { id: "approvals", label: "Adviser Approval Updates" },
        { id: "team-activity", label: "Team Activity Updates" },
      ],
    },
    {
      id: "settings",
      label: "Settings",
      views: [
        { id: "general", label: "General Preferences" },
        { id: "notifications", label: "Notification Preferences" },
        { id: "display", label: "Display Preferences" },
        { id: "privacy", label: "Privacy and Security" },
      ],
    },
    {
      id: "help",
      label: "Help & Guide",
      views: [],
    },
  ],
};

/* ==========================================
   GLOBAL ROUTE REGISTRY
========================================== */

export const MAIN_NAV = [
  {
    group: "Main",
    sections: [
      {
        id: "overview",
        label: "Dashboard",
        path: "/dashboard/overview",
        views: [],
      },
    ],
  },
  SYSTEM_GROUP,
];

/* ==========================================
   PROJECT ROUTE REGISTRY
========================================== */

export const PROJECT_NAV = [
  {
    group: "Project Workspace",
    sections: [
      {
        id: "overview",
        label: "Dashboard",
        path: "/dashboard/overview",
        views: [],
      },
      {
        id: "components",
        label: "Project Sections",
        scope: "project",
        views: [
          { id: "list", label: "Section List" },
          { id: "details", label: "Section Details" },
          { id: "status", label: "Section Status" },
          { id: "approval", label: "Approval Status" },
        ],
      },
      {
        id: "feedback",
        label: "Feedback & Issues",
        scope: "project",
        views: [
          { id: "all", label: "All Feedback" },
          { id: "add", label: "Add Feedback" },
          { id: "details", label: "Feedback Details" },
          { id: "clarifications", label: "Clarification Requests" },
          { id: "unresolved", label: "Unresolved Issues" },
        ],
      },
      {
        id: "revisions",
        label: "Revision Reviews",
        scope: "project",
        views: [
          { id: "pending", label: "Pending Revisions" },
          { id: "awaiting-review", label: "Awaiting Review" },
          { id: "submitted", label: "Submitted Revisions" },
          { id: "under-review", label: "Under Review" },
          { id: "for-revision", label: "For Revision" },
          { id: "resubmitted", label: "Resubmitted" },
          { id: "approved", label: "Approved" },
        ],
      },
      {
        id: "files",
        label: "Files & Links",
        scope: "project",
        views: [
          { id: "uploaded", label: "Uploaded Files" },
          { id: "links", label: "Document Links" },
          { id: "references", label: "Reference Materials" },
          { id: "by-component", label: "Files by Component" },
        ],
      },
      {
        id: "history",
        label: "Revision History",
        scope: "project",
        views: [
          { id: "timeline", label: "Revision Timeline" },
          { id: "previous-feedback", label: "Previous Feedback" },
          { id: "changes", label: "Changes Made" },
          { id: "records", label: "Revision Records" },
        ],
      },
      {
        id: "team",
        label: "Team",
        scope: "project",
        views: [
          { id: "members", label: "Team Members" },
          { id: "tasks", label: "Assigned Tasks" },
          { id: "responsibilities", label: "Member Responsibilities" },
          { id: "progress", label: "Team Progress" },
        ],
      },
      {
        id: "project-settings",
        label: "Project Settings",
        scope: "project",
        views: [],
      },
    ],
  },
  SYSTEM_GROUP,
];

/* ==========================================
   SECTION LOOKUP
========================================== */

export const ALL_SECTIONS = [
  ...MAIN_NAV.flatMap((group) => group.sections),
  ...PROJECT_NAV.flatMap((group) => group.sections),
];

export const findSection = (id) =>
  ALL_SECTIONS.find((section) => section.id === id);

/* ==========================================
   ROLE HELPERS
========================================== */

export const isInstructorRole = (role) =>
  String(role || "").trim().toLowerCase() === "adviser";

/* ==========================================
   GLOBAL SIDEBAR
========================================== */

export const GLOBAL_SIDEBAR = [
  {
    heading: "Global Navigation",
    items: [
      {
        label: "Home — My Projects",
        icon: "home",
        to: "/dashboard/overview",
        match: (section) => section === "overview",
        desc: "Manage your academic projects.",
      },
      {
        label: "Settings",
        icon: "settings",
        to: "/dashboard/settings/general",
        match: (section) => section === "settings",
        desc: "Manage how AURA looks and behaves for you.",
      },
      {
        label: "Account",
        icon: "user",
        to: "/dashboard/account/profile",
        match: (section) => section === "account",
        desc: "Your profile, password and account options.",
      },
      {
        label: "Help & Guide",
        icon: "help",
        to: "/dashboard/help",
        match: (section) => section === "help",
        desc: "Learn how to turn adviser feedback into clear revision tasks.",
      },
    ],
  },
];

export const INSTRUCTOR_GLOBAL_SIDEBAR =
  GLOBAL_SIDEBAR.map((group) => ({
    ...group,
    items: group.items.map((item) => {
      if (item.to === "/dashboard/overview") {
        return {
          ...item,
          label: "Home — Supervised Projects",
          desc: "Access and monitor your supervised academic projects.",
        };
      }

      if (item.to === "/dashboard/help") {
        return {
          ...item,
          desc: "Learn how to review student work and provide academic feedback.",
        };
      }

      return { ...item };
    }),
  }));

/* ==========================================
   SHARED PROJECT NAVIGATION ITEMS
========================================== */

const OVERVIEW_ITEM = {
  label: "Dashboard",
  icon: "home",
  to: "/dashboard/overview",
  match: (section) => section === "overview",
  desc: "Monitor project progress and academic activities.",
};

const SECTIONS_ITEM = {
  label: "Project Sections",
  icon: "sections",
  to: "/dashboard/components/list",
  match: (section) => section === "components",
  desc: "Manage chapters, diagrams, prototypes and academic deliverables.",
  tabs: ["list", "status", "approval"],
};

const ACTIONS_ITEM = {
  label: "Next Actions",
  icon: "actions",
  to: "/dashboard/team/tasks",
  match: (section, view) =>
    section === "team" && view === "tasks",
  desc: "Track revision tasks, assignments and deadlines.",
  tabs: [],
};

const FEEDBACK_ITEM = {
  label: "Feedback",
  icon: "journal",
  to: "/dashboard/feedback/all",
  badge: "unresolvedFeedback",
  match: (section) => section === "feedback",
  desc: "Manage academic feedback and clarification requests.",
  tabs: [
    "all",
    "unresolved",
    "clarifications",
  ],
};

const SUBMISSIONS_ITEM = {
  label: "Submissions",
  icon: "send",
  to: "/dashboard/revisions/pending",
  match: (section) => section === "revisions",
  desc: "Submit academic work and track review decisions.",
  tabs: [],
};

const RESOURCES_ITEM = {
  label: "Resources",
  icon: "file",
  to: "/dashboard/files/uploaded",
  match: (section) => section === "files",
  desc: "Project documents, links and reference materials.",
};

const HISTORY_ITEM = {
  label: "Activity & History",
  icon: "history",
  to: "/dashboard/history/timeline",
  match: (section) => section === "history",
  desc: "Track academic revisions, feedback versions and project activity.",
  tabs: [
    "timeline",
    "changes",
    "previous-feedback",
    "records",
  ],
};

const TEAM_ITEM = {
  label: "Team Members",
  icon: "team",
  to: "/dashboard/team/members",
  match: (section, view) =>
    section === "team" && view !== "tasks",
  desc: "View project members, responsibilities and team progress.",
  tabs: [
    "members",
    "responsibilities",
    "progress",
  ],
};

const SETTINGS_ITEM = {
  label: "Project Settings",
  icon: "settings",
  to: "/dashboard/project-settings",
  match: (section) => section === "project-settings",
  desc: "Manage project details, deadline and status.",
};

/* ==========================================
   STUDENT PROJECT SIDEBAR
========================================== */

export const PROJECT_SIDEBAR = [
  { heading: "Workspace", items: [OVERVIEW_ITEM, SECTIONS_ITEM, ACTIONS_ITEM, TEAM_ITEM, SETTINGS_ITEM] },
];

/* ==========================================
   INSTRUCTOR PROJECT SIDEBAR
========================================== */

export const INSTRUCTOR_PROJECT_SIDEBAR = [
  {
    heading: "Academic Supervision",
    items: [
      {
        ...OVERVIEW_ITEM,
        desc: "Monitor academic progress and work requiring your attention.",
      },
      {
        ...SUBMISSIONS_ITEM,
        label: "Review Queue",
        to: "/dashboard/revisions/awaiting-review",
        desc: "Review student submissions and record academic decisions.",
      },
      {
        ...FEEDBACK_ITEM,
        label: "Feedback & Clarifications",
        desc: "Provide academic guidance and respond to student questions.",
      },
      {
        ...SECTIONS_ITEM,
        desc: "Monitor academic deliverables and section approval status.",
      },
    ],
  },
  {
    heading: "Project Information",
    items: [
      RESOURCES_ITEM,
      HISTORY_ITEM,
      TEAM_ITEM,
      {
        ...SETTINGS_ITEM,
        label: "Project Information",
        desc: "View project details, deadlines and academic status.",
      },
    ],
  },
];

/* ==========================================
   ROLE-SPECIFIC NAVIGATION RESOLVER
========================================== */

export function getSidebar({
  hasProject = false,
  role = "student",
  canManageProject = false,
} = {}) {
  const isInstructor = isInstructorRole(role);

  if (!hasProject) {
    return isInstructor
      ? INSTRUCTOR_GLOBAL_SIDEBAR
      : GLOBAL_SIDEBAR;
  }

  if (isInstructor) {
    return INSTRUCTOR_PROJECT_SIDEBAR;
  }

  return PROJECT_SIDEBAR.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      if (item.to === "/dashboard/project-settings") {
        return canManageProject;
      }

      return true;
    }),
  })).filter((group) => group.items.length > 0);
}

/* ==========================================
   ADDITIONAL PAGE DESCRIPTIONS
========================================== */

const EXTRA_DESC = {
  notifications:
    "Updates about feedback, deadlines, approvals and your team.",
};

/* ==========================================
   PAGE HEADER AND TAB METADATA
========================================== */

export function getPageMeta(
  sectionId,
  viewId,
  hasProject,
  options = {}
) {
  const section = findSection(sectionId);

  if (
    !section ||
    (section.scope === "project" && !hasProject)
  ) {
    return null;
  }

  const sidebar = getSidebar({
    hasProject,
    role: options.role || "student",
    canManageProject:
      options.canManageProject ?? true,
  });

  const item = sidebar
    .flatMap((group) => group.items)
    .find((entry) =>
      entry.match(sectionId, viewId)
    ) ??
    (
      isInstructorRole(options.role) &&
      ACTIONS_ITEM.match(sectionId, viewId)
        ? {
            ...ACTIONS_ITEM,
            desc: "Monitor student revision tasks and completion progress.",
          }
        : undefined
    );

  const view = section.views.find(
    (entry) => entry.id === viewId
  );

  const tabIds =
    sectionId === "notifications" ? [] :
    item?.tabs ??
    section.views.map((entry) => entry.id);

  const tabs = tabIds
    .map((id) =>
      section.views.find(
        (entry) => entry.id === id
      )
    )
    .filter(Boolean);

  const showTabs = tabs.length > 1;

  return {
    title:
      item?.label ??
      (
        showTabs
          ? section.label
          : view?.label ?? section.label
      ),

    desc:
      item?.desc ??
      EXTRA_DESC[sectionId] ??
      "",

    tabs: showTabs ? tabs : [],
  };
}
