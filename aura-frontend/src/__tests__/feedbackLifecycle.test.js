
import {
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import {
  getFeedbackVersions,
  getLatestFeedback,
  getLinkedTasks,
  getFeedbackTaskStats,
  validateFeedbackEdit,
  validateFeedbackStatus,
  validateTaskCreation,
  validateRevision,
} from "../utils/feedbackLifecycle";

// =====================================================
// TEST FIXTURES
// =====================================================

const PROJECT_ID = 101;
const COMPONENT_ID = 201;

let components;
let feedbackAll;
let tasks;
let original;
let latest;

function makeFeedback(overrides = {}) {
  return {
    id: 301,
    projectId: PROJECT_ID,
    componentId: COMPONENT_ID,
    type: "Feedback",
    text: "Reorganize the literature review.",
    status: "Open",
    version: 1,
    previousFeedbackId: null,
    supersededById: null,
    resolvedAt: null,
    archived: false,
    ...overrides,
  };
}

function makeTask(overrides = {}) {
  return {
    id: 401,
    projectId: PROJECT_ID,
    componentId: COMPONENT_ID,
    feedbackId: 301,
    title: "Revise literature review",
    status: "To Do",
    completedAt: null,
    archived: false,
    ...overrides,
  };
}

beforeEach(() => {
  components = [
    {
      id: COMPONENT_ID,
      projectId: PROJECT_ID,
      name: "Chapter 2",
      status: "For Revision",
      archived: false,
    },
    {
      id: 202,
      projectId: PROJECT_ID,
      name: "Chapter 3",
      status: "Pending",
      archived: false,
    },
    {
      id: 203,
      projectId: 999,
      name: "Foreign section",
      status: "Pending",
      archived: false,
    },
  ];

  original = makeFeedback({
    status: "Superseded",
    supersededById: 302,
  });

  latest = makeFeedback({
    id: 302,
    version: 2,
    previousFeedbackId: 301,
    text: "Organize studies by research theme.",
  });

  feedbackAll = [original, latest];

  tasks = [
    makeTask(),
    makeTask({
      id: 402,
      feedbackId: 302,
      status: "Done",
      completedAt: "2026-12-01T08:00:00Z",
    }),
  ];
});

function feedbackContext(overrides = {}) {
  return {
    projectId: PROJECT_ID,
    feedback: latest,
    feedbackAll,
    components,
    tasks,
    ...overrides,
  };
}

function taskContext(overrides = {}) {
  return {
    projectId: PROJECT_ID,
    componentId: COMPONENT_ID,
    feedbackId: latest.id,
    components,
    feedbackAll,
    ...overrides,
  };
}

function revisionContext(overrides = {}) {
  return {
    projectId: PROJECT_ID,
    componentId: COMPONENT_ID,
    feedbackId: original.id,
    taskId: tasks[0].id,
    summary: "Reorganized studies by theme.",
    feedbackAll,
    components,
    tasks,
    ...overrides,
  };
}

// =====================================================
// 1. FEEDBACK VERSION CHAIN — 6 TESTS
// =====================================================

describe("feedback version chain integrity", () => {
  it("returns a standalone feedback version", () => {
    const standalone = makeFeedback();

    expect(
      getFeedbackVersions(
        standalone,
        [standalone]
      )
    ).toEqual([standalone]);

    expect(
      getLatestFeedback(
        standalone,
        [standalone]
      )
    ).toEqual(standalone);
  });

  it("returns versions in chronological order", () => {
    const third = makeFeedback({
      id: 303,
      version: 3,
      previousFeedbackId: 302,
    });

    latest.status = "Superseded";
    latest.supersededById = 303;

    const records = [
      third,
      original,
      latest,
    ];

    expect(
      getFeedbackVersions(
        latest,
        records
      ).map((item) => item.id)
    ).toEqual([301, 302, 303]);

    expect(
      getLatestFeedback(
        original,
        records
      )
    ).toEqual(third);
  });

  it("supports numeric and string identifiers", () => {
    latest.previousFeedbackId = "301";
    original.supersededById = "302";

    expect(
      getFeedbackVersions(
        latest,
        feedbackAll
      ).map((item) => item.id)
    ).toEqual([301, 302]);

    expect(
      getLatestFeedback(
        original,
        feedbackAll
      )?.id
    ).toBe(302);
  });

  it("rejects a missing predecessor", () => {
    latest.previousFeedbackId = 99999;

    expect(
      getFeedbackVersions(
        latest,
        feedbackAll
      )
    ).toEqual([]);

    expect(
      getLatestFeedback(
        latest,
        feedbackAll
      )
    ).toBeNull();
  });

  it("rejects circular version relationships", () => {
    original.previousFeedbackId = 302;
    latest.supersededById = 301;

    expect(
      getFeedbackVersions(
        latest,
        feedbackAll
      )
    ).toEqual([]);
  });

  it("rejects branching and cross-scope versions", () => {
    const duplicateSuccessor = makeFeedback({
      id: 303,
      previousFeedbackId: 301,
      version: 2,
    });

    expect(
      getFeedbackVersions(
        original,
        [
          ...feedbackAll,
          duplicateSuccessor,
        ]
      )
    ).toEqual([]);

    latest.projectId = 999;

    expect(
      getFeedbackVersions(
        original,
        feedbackAll
      )
    ).toEqual([]);

    latest.projectId = PROJECT_ID;
    latest.componentId = 202;

    expect(
      getFeedbackVersions(
        original,
        feedbackAll
      )
    ).toEqual([]);
  });
});

// =====================================================
// 2. LINKED TASK CALCULATIONS — 5 TESTS
// =====================================================

describe("feedback-linked task calculations", () => {
  it("includes tasks from every feedback version", () => {
    const linked = getLinkedTasks(
      latest,
      feedbackAll,
      tasks
    );

    expect(
      linked.map((task) => task.id)
    ).toEqual([401, 402]);
  });

  it("restricts historical statistics to the original version", () => {
    const linked = getLinkedTasks(
      original,
      feedbackAll,
      tasks,
      { includeVersions: false }
    );

    expect(
      linked.map((task) => task.id)
    ).toEqual([401]);

    expect(
      getFeedbackTaskStats(
        original,
        feedbackAll,
        tasks
      )
    ).toMatchObject({
      totalTaskCount: 1,
      completedTaskCount: 0,
      openTaskCount: 1,
      completionRate: 0,
    });
  });

  it("excludes archived and unrelated tasks", () => {
    tasks.push(
      makeTask({
        id: 403,
        archived: true,
      }),
      makeTask({
        id: 404,
        feedbackId: null,
      }),
      makeTask({
        id: 405,
        feedbackId: 999,
      })
    );

    expect(
      getLinkedTasks(
        latest,
        feedbackAll,
        tasks
      ).map((task) => task.id)
    ).toEqual([401, 402]);
  });

  it("excludes tasks from other projects and sections", () => {
    tasks.push(
      makeTask({
        id: 403,
        projectId: 999,
      }),
      makeTask({
        id: 404,
        componentId: 202,
      })
    );

    expect(
      getLinkedTasks(
        latest,
        feedbackAll,
        tasks
      )
    ).toHaveLength(2);
  });

  it("calculates completion using only active linked tasks", () => {
    tasks.push(
      makeTask({
        id: 403,
        status: "Needs Clarification",
      }),
      makeTask({
        id: 404,
        status: "Done",
        archived: true,
      })
    );

    expect(
      getFeedbackTaskStats(
        latest,
        feedbackAll,
        tasks
      )
    ).toMatchObject({
      totalTaskCount: 3,
      completedTaskCount: 1,
      openTaskCount: 2,
      completionRate: 33,
    });

    expect(
      getFeedbackTaskStats(
        latest,
        feedbackAll,
        []
      )
    ).toMatchObject({
      totalTaskCount: 0,
      completedTaskCount: 0,
      openTaskCount: 0,
      completionRate: 0,
    });
  });
});

// =====================================================
// 3. FEEDBACK RESOLUTION — 5 TESTS
// =====================================================

describe("feedback resolution validation", () => {
  it("allows editing only the latest valid version", () => {
    expect(
      validateFeedbackEdit(
        feedbackContext()
      )
    ).toBe("");

    expect(
      validateFeedbackEdit(
        feedbackContext({
          feedback: original,
        })
      )
    ).toMatch(/replaced by a newer/i);
  });

  it("blocks resolution while historical tasks remain unfinished", () => {
    expect(
      validateFeedbackStatus(
        feedbackContext({
          status: "Resolved",
        })
      )
    ).toMatch(/unfinished linked task/i);
  });

  it("allows resolution after every linked task is complete", () => {
    tasks[0].status = "Done";

    expect(
      validateFeedbackStatus(
        feedbackContext({
          status: "Resolved",
        })
      )
    ).toBe("");

    latest.status = "Resolved";

    expect(
      validateFeedbackStatus(
        feedbackContext({
          status: "Open",
        })
      )
    ).toBe("");
  });

  it("respects server-reported unfinished task counts", () => {
    tasks[0].status = "Done";
    latest.openTaskCount = 2;

    expect(
      validateFeedbackStatus(
        feedbackContext({
          status: "Resolved",
        })
      )
    ).toMatch(/2 unfinished/i);
  });

  it("rejects invalid statuses and unavailable feedback", () => {
    expect(
      validateFeedbackStatus(
        feedbackContext({
          status: "Superseded",
        })
      )
    ).toMatch(/invalid feedback status/i);

    expect(
      validateFeedbackEdit(
        feedbackContext({
          projectId: 999,
        })
      )
    ).toMatch(/not found/i);

    components[0].archived = true;

    expect(
      validateFeedbackStatus(
        feedbackContext({
          status: "Resolved",
        })
      )
    ).toMatch(/archived section/i);
  });
});

// =====================================================
// 4. TASK CREATION — 5 TESTS
// =====================================================

describe("feedback task creation validation", () => {
  it("allows general and feedback-linked tasks in active sections", () => {
    expect(
      validateTaskCreation(
        taskContext()
      )
    ).toBe("");

    expect(
      validateTaskCreation(
        taskContext({
          feedbackId: null,
        })
      )
    ).toBe("");

    expect(
      validateTaskCreation(
        taskContext({
          componentId: null,
        })
      )
    ).toBe("");
  });

  it("rejects tasks linked to resolved feedback", () => {
    latest.status = "Resolved";

    expect(
      validateTaskCreation(
        taskContext()
      )
    ).toMatch(/only open feedback/i);
  });

  it("rejects tasks linked to superseded feedback", () => {
    expect(
      validateTaskCreation(
        taskContext({
          feedbackId: original.id,
        })
      )
    ).toMatch(/replaced by a newer/i);
  });

  it("rejects tasks in approved sections", () => {
    components[0].status = "Approved";

    expect(
      validateTaskCreation(
        taskContext()
      )
    ).toMatch(/approved section/i);

    expect(
      validateTaskCreation(
        taskContext({
          feedbackId: null,
        })
      )
    ).toMatch(/approved section/i);
  });

  it("rejects invalid section and feedback relationships", () => {
    expect(
      validateTaskCreation(
        taskContext({
          componentId: 202,
        })
      )
    ).toMatch(/does not match the feedback/i);

    expect(
      validateTaskCreation(
        taskContext({
          feedbackId: 99999,
        })
      )
    ).toMatch(/not found/i);

    expect(
      validateTaskCreation(
        taskContext({
          componentId: 203,
          feedbackId: null,
        })
      )
    ).toMatch(/valid project section/i);

    components[0].archived = true;

    expect(
      validateTaskCreation(
        taskContext({
          feedbackId: null,
        })
      )
    ).toMatch(/valid project section/i);
  });
});

// =====================================================
// 5. REVISION RELATIONSHIPS — 5 TESTS
// =====================================================

describe("revision relationship validation", () => {
  it("allows recording revisions against historical feedback", () => {
    expect(
      validateRevision(
        revisionContext()
      )
    ).toBe("");

    expect(original.status).toBe(
      "Superseded"
    );

    expect(original.text).toBe(
      "Reorganize the literature review."
    );
  });

  it("accepts task-only and feedback-only revision relationships", () => {
    expect(
      validateRevision(
        revisionContext({
          componentId: null,
          feedbackId: null,
        })
      )
    ).toBe("");

    expect(
      validateRevision(
        revisionContext({
          componentId: null,
          taskId: null,
        })
      )
    ).toBe("");

    expect(
      validateRevision(
        revisionContext({
          feedbackId: null,
          taskId: null,
        })
      )
    ).toBe("");
  });

  it("rejects empty revision summaries and missing relationships", () => {
    expect(
      validateRevision(
        revisionContext({
          summary: "   ",
        })
      )
    ).toMatch(/describe the changes/i);

    expect(
      validateRevision(
        revisionContext({
          componentId: null,
          feedbackId: null,
          taskId: null,
        })
      )
    ).toMatch(/valid project section/i);
  });

  it("rejects mismatched task, feedback and section identifiers", () => {
    expect(
      validateRevision(
        revisionContext({
          feedbackId: latest.id,
        })
      )
    ).toMatch(/does not belong/i);

    expect(
      validateRevision(
        revisionContext({
          componentId: 202,
        })
      )
    ).toMatch(/does not match the task/i);

    expect(
      validateRevision(
        revisionContext({
          taskId: null,
          componentId: 202,
        })
      )
    ).toMatch(/does not match the feedback/i);
  });

  it("rejects archived, missing and cross-project records", () => {
    expect(
      validateRevision(
        revisionContext({
          taskId: 99999,
        })
      )
    ).toMatch(/task not found/i);

    expect(
      validateRevision(
        revisionContext({
          feedbackId: 99999,
        })
      )
    ).toMatch(/feedback not found/i);

    tasks[0].archived = true;

    expect(
      validateRevision(
        revisionContext()
      )
    ).toMatch(/valid active task/i);

    tasks[0].archived = false;
    tasks[0].projectId = 999;

    expect(
      validateRevision(
        revisionContext()
      )
    ).toMatch(/valid active task/i);

    tasks[0].projectId = PROJECT_ID;
    components[0].archived = true;

    expect(
      validateRevision(
        revisionContext()
      )
    ).toMatch(/valid project section/i);
  });
});
