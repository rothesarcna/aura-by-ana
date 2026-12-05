
import { describe, expect, it } from "vitest";

import {
  notificationFallback,
  resolveNotificationDestination,
} from "../utils/notificationNavigation";

const projectId = "10";

const workspace = {
  components: [
    { id: "18", projectId, archived: false },
    { id: "19", projectId, archived: true },
    { id: "20", projectId: "99", archived: false },
  ],

  feedback: [
    {
      id: "30",
      projectId,
      componentId: "18",
      status: "Open",
    },
    {
      id: "31",
      projectId,
      componentId: "18",
      status: "Superseded",
    },
  ],

  tasks: [
    {
      id: "40",
      projectId,
      componentId: "18",
    },
    {
      id: "41",
      projectId,
      componentId: "19",
    },
  ],

  submissions: [
    {
      id: "50",
      componentId: "18",
    },
  ],

  files: [
    {
      id: "60",
      componentId: "18",
      kind: "file",
    },
    {
      id: "61",
      componentId: "18",
      kind: "link",
    },
    {
      id: "62",
      componentId: "18",
      kind: "reference",
    },
    {
      id: "63",
      kind: "link",
    },
  ],
};

const destination = (
  targetType,
  targetId,
  type,
  overrides = {}
) =>
  resolveNotificationDestination(
    {
      projectId,
      targetType,
      targetId,
      type,
      ...overrides,
    },
    workspace,
    projectId
  );

describe("notification navigation", () => {
  it("opens the exact active section", () => {
    expect(
      destination("SECTION", "18", "DEADLINE")
    ).toBe("/dashboard/components/details?id=18");
  });

  it("does not open archived sections", () => {
    expect(
      destination("SECTION", "19", "DEADLINE")
    ).toBe("/dashboard/components/list");
  });

  it("rejects sections belonging to another project", () => {
    expect(
      destination("SECTION", "20", "DEADLINE")
    ).toBe("/dashboard/components/list");
  });

  it("opens exact feedback details", () => {
    expect(
      destination("FEEDBACK", "30", "NEW_FEEDBACK")
    ).toBe(
      "/dashboard/feedback/details?id=30&componentId=18"
    );
  });

  it("does not open superseded feedback", () => {
    expect(
      destination("FEEDBACK", "31", "NEW_FEEDBACK")
    ).toBe("/dashboard/feedback/all");
  });

  it("opens section-scoped next actions", () => {
    expect(
      destination("TASK", "40", "TASK_ASSIGNED")
    ).toBe("/dashboard/team/tasks?componentId=18");
  });

  it("falls back for tasks in archived sections", () => {
    expect(
      destination("TASK", "41", "TASK_ASSIGNED")
    ).toBe("/dashboard/team/tasks");
  });

  it("opens the submitted section", () => {
    expect(
      destination("SUBMISSION", "50", "WORK_SUBMITTED")
    ).toBe("/dashboard/components/details?id=18");
  });

  it("opens section-scoped uploaded files", () => {
    expect(
      destination("RESOURCE", "60", "DOCUMENT_UPLOADED")
    ).toBe("/dashboard/files/uploaded?componentId=18");
  });

  it("opens document links", () => {
    expect(
      destination("RESOURCE", "61", "DOCUMENT_ADDED")
    ).toBe("/dashboard/files/links?componentId=18");
  });

  it("opens reference materials", () => {
    expect(
      destination("RESOURCE", "62", "DOCUMENT_ADDED")
    ).toBe("/dashboard/files/references?componentId=18");
  });

  it("supports project-level resources", () => {
    expect(
      destination("RESOURCE", "63", "DOCUMENT_ADDED")
    ).toBe("/dashboard/files/links");
  });

  it("falls back when a record no longer exists", () => {
    expect(
      destination("TASK", "999", "TASK_OVERDUE")
    ).toBe("/dashboard/team/tasks");
  });

  it("supports legacy notifications", () => {
    expect(
      destination(null, null, "NEW_FEEDBACK")
    ).toBe("/dashboard/feedback/all");
  });

  it("rejects mismatched project context", () => {
    expect(
      destination("SECTION", "18", "DEADLINE", {
        projectId: "99",
      })
    ).toBe("/dashboard/overview");
  });

  it("supports account-level notifications", () => {
    expect(
      destination(null, null, "NEW_FEEDBACK", {
        projectId: null,
      })
    ).toBe("/dashboard/overview");
  });

  it("supports numeric and string IDs", () => {
    expect(
      destination("SECTION", 18, "DEADLINE")
    ).toBe("/dashboard/components/details?id=18");
  });

  it("handles unknown notification types", () => {
    expect(
      notificationFallback({
        type: "UNKNOWN",
        category: "team",
      })
    ).toBe("/dashboard/history/timeline");
  });

  it("handles unknown target types", () => {
    expect(
      destination("UNKNOWN", "18", "DEADLINE")
    ).toBe("/dashboard/components/list");
  });
});
