
// Sections marked scope: "project" require a selected project.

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
        {
          id: "new-feedback",
          label: "New Feedback",
        },
        {
          id: "reminders",
          label: "Revision Reminders",
        },
        {
          id: "deadlines",
          label: "Upcoming Deadlines",
        },
        {
          id: "approvals",
          label: "Adviser Approval Updates",
        },
        {
          id: "team-activity",
          label: "Team Activity Updates",
        },
      ],
    },
    {
      id: "settings",
      label: "Settings",
      views: [
        {
          id: "general",
          label: "General Preferences",
        },
        {
          id: "notifications",
          label: "Notification Preferences",
        },
        {
          id: "display",
          label: "Display Preferences",
        },
        {
          id: "privacy",
          label: "Privacy and Security",
        },
      ],
    },
    {
      id: "help",
      label: "Help & Guide",
      views: [],
    },
  ],
};

// ==========================================
// GLOBAL ROUTE REGISTRY
// ==========================================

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

// ==========================================
// PROJECT ROUTE REGISTRY
// ==========================================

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
        label: "Components",
        scope: "project",
        views: [
          {
            id: "list",
            label: "Component List",
          },
          {
            id: "details",
            label: "Component Details",
          },
          {
            id: "status",
            label: "Component Status",
          },
          {
            id: "approval",
            label: "Adviser Approval Status",
          },
        ],
      },
      {
        id: "feedback",
        label: "Feedback & Issues",
        scope: "project",
        views: [
          {
            id: "all",
            label: "All Feedback",
          },
          {
            id: "add",
            label: "Add Feedback",
          },
          {
            id: "details",
            label: "Feedback Details",
          },
          {
            id: "clarifications",
            label: "Clarification Requests",
          },
          {
            id: "unresolved",
            label: "Unresolved Issues",
          },
        ],
      },
      {
        id: "revisions",
        label: "Revision Reviews",
        scope: "project",
        views: [
          {
            id: "pending",
            label: "Pending Revisions",
          },
          {
            id: "submitted",
            label: "Submitted Revisions",
          },
          {
            id: "under-review",
            label: "Under Review",
          },
          {
            id: "for-revision",
            label: "For Revision",
          },
          {
            id: "resubmitted",
            label: "Resubmitted",
          },
          {
            id: "approved",
            label: "Approved",
          },
        ],
      },
      {
        id: "files",
        label: "Files & Links",
        scope: "project",
        views: [
          {
            id: "uploaded",
            label: "Uploaded Files",
          },
          {
            id: "links",
            label: "Document Links",
          },
          {
            id: "references",
            label: "Reference Materials",
          },
          {
            id: "by-component",
            label: "Files by Component",
          },
        ],
      },
      {
        id: "history",
        label: "Revision History",
        scope: "project",
        views: [
          {
            id: "timeline",
            label: "Revision Timeline",
          },
          {
            id: "previous-feedback",
            label: "Previous Feedback",
          },
          {
            id: "changes",
            label: "Changes Made",
          },
          {
            id: "records",
            label: "Revision Records",
          },
        ],
      },
      {
        id: "team",
        label: "Team",
        scope: "project",
        views: [
          {
            id: "members",
            label: "Team Members",
          },
          {
            id: "tasks",
            label: "Assigned Tasks",
          },
          {
            id: "responsibilities",
            label: "Member Responsibilities",
          },
          {
            id: "progress",
            label: "Team Progress",
          },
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

// ==========================================
// SECTION LOOKUP
// ==========================================

export const ALL_SECTIONS = [
  ...MAIN_NAV.flatMap((g) => g.sections),
  ...PROJECT_NAV.flatMap((g) => g.sections),
];

export const findSection = (id) =>
  ALL_SECTIONS.find((s) => s.id === id);

// ==========================================
// GLOBAL SIDEBAR
// ==========================================

export const GLOBAL_SIDEBAR = [
  {
    heading: "Global Navigation",
    items: [
      {
        label: "Home — My Projects",
        icon: "home",
        to: "/dashboard/overview",
        match: (s) => s === "overview",
      },
      {
        label: "Settings",
        icon: "settings",
        to: "/dashboard/settings/general",
        match: (s) => s === "settings",
        desc: "Manage how AURA looks and behaves for you.",
      },
      {
        label: "Account",
        icon: "user",
        to: "/dashboard/account/profile",
        match: (s) => s === "account",
        desc: "Your profile, password and account options.",
      },
      {
        label: "Help & Guide",
        icon: "help",
        to: "/dashboard/help",
        match: (s) => s === "help",
        desc: "Learn how to turn adviser feedback into clear revision tasks.",
      },
    ],
  },
];

// ==========================================
// PROJECT SIDEBAR
// ==========================================

export const PROJECT_SIDEBAR = [
  {
    heading: "Main",
    items: [
      {
        label: "Dashboard",
        icon: "home",
        to: "/dashboard/overview",
        match: (s) => s === "overview",
      },
    ],
  },
  {
    heading: "Project Management",
    items: [
      {
        label: "Project Sections",
        icon: "sections",
        to: "/dashboard/components/list",
        match: (s) => s === "components",
        desc: "Every chapter, diagram, prototype and presentation in this project.",
        tabs: [
          "list",
          "status",
          "approval",
        ],
      },
      {
        label: "Files & Links",
        icon: "file",
        to: "/dashboard/files/uploaded",
        match: (s) => s === "files",
        desc: "Documents, links and reference materials for this project.",
      },
      {
        label: "Team Members",
        icon: "team",
        to: "/dashboard/team/members",
        match: (s, v) =>
          s === "team" && v !== "tasks",
        desc: "Who is on the team and what each person is responsible for.",
        tabs: [
          "members",
          "responsibilities",
          "progress",
        ],
      },
    ],
  },
  {
    heading: "Feedback & Revisions",
    items: [
      {
        label: "Feedback Journal",
        icon: "journal",
        to: "/dashboard/feedback/all",
        badge: "unresolvedFeedback",
        match: (s, v) =>
          s === "feedback" &&
          v !== "clarifications",
        desc: "Everything your adviser has said, and what is still open.",
        tabs: [
          "all",
          "unresolved",
          "add",
        ],
      },
      {
        label: "Revision History",
        icon: "history",
        to: "/dashboard/history/timeline",
        match: (s) => s === "history",
        desc: "Track academic revisions, feedback versions and recorded project activity.",

        // FIX-006:
        // Expose all four existing history views.
        tabs: [
          "timeline",
          "changes",
          "previous-feedback",
          "records",
        ],
      },
      {
        label: "Clarification Tracker",
        icon: "clarify",
        to: "/dashboard/feedback/clarifications",
        match: (s, v) =>
          s === "feedback" &&
          v === "clarifications",
        desc: "Questions you asked about unclear feedback.",
        tabs: [],
      },
      {
        label: "Next Actions",
        icon: "actions",
        to: "/dashboard/team/tasks",
        match: (s, v) =>
          s === "team" && v === "tasks",
        desc: "Tasks created from feedback, who owns them and when they are due.",
        tabs: [],
      },
    ],
  },
  {
    heading: "Project Delivery",
    items: [
      {
        label: "Submissions",
        icon: "send",
        to: "/dashboard/revisions/pending",
        match: (s) => s === "revisions",
        desc: "Track each revision from pending to approved.",
      },
    ],
  },
  {
    heading: "Settings",
    items: [
      {
        label: "Project Settings",
        icon: "settings",
        to: "/dashboard/project-settings",
        match: (s) =>
          s === "project-settings",
        desc: "Manage project details, deadline and status.",
      },
    ],
  },
];

// ==========================================
// ADDITIONAL PAGE DESCRIPTIONS
// ==========================================

const EXTRA_DESC = {
  notifications:
    "Updates about feedback, deadlines, approvals and your team.",
};

// ==========================================
// PAGE HEADER AND TAB METADATA
// ==========================================

export function getPageMeta(
  sectionId,
  viewId,
  hasProject
) {
  const section = findSection(sectionId);

  if (
    !section ||
    (
      section.scope === "project" &&
      !hasProject
    )
  ) {
    return null;
  }

  const sidebar = hasProject
    ? PROJECT_SIDEBAR
    : GLOBAL_SIDEBAR;

  const item = sidebar
    .flatMap((g) => g.items)
    .find((i) =>
      i.match(sectionId, viewId)
    );

  const view = section.views.find(
    (v) => v.id === viewId
  );

  const tabIds =
    item?.tabs ??
    section.views.map((v) => v.id);

  const tabs = tabIds
    .map((id) =>
      section.views.find(
        (v) => v.id === id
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
