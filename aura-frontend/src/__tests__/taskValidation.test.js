
import { describe, expect, it } from "vitest";

import {
  MAX_TASK_TITLE_LENGTH,
  MAX_TASK_DESCRIPTION_LENGTH,
  normalizeTaskTitle,
  validateTaskTitle,
  validateTaskDescription,
  findDuplicateTask,
  duplicateTaskMessage,
  validateTaskDraft,
} from "../utils/taskValidation";

const PROJECT_ID = "101";
const SECTION_ID = "1001";

const createTask = (overrides = {}) => ({
  id: "501",
  projectId: PROJECT_ID,
  componentId: SECTION_ID,
  title: "Revise related literature",
  description: "Update the supporting references.",
  status: "To Do",
  archived: false,
  ...overrides,
});

const validate = (overrides = {}) =>
  validateTaskDraft({
    tasks: [createTask()],
    projectId: PROJECT_ID,
    componentId: SECTION_ID,
    title: "Update research objectives",
    description: "",
    ...overrides,
  });

/* ==========================================
   TITLE NORMALIZATION
========================================== */

describe("Task title normalization", () => {
  it("converts titles to lowercase", () => {
    expect(
      normalizeTaskTitle("REVISE ABSTRACT")
    ).toBe("revise abstract");
  });

  it("removes surrounding whitespace", () => {
    expect(
      normalizeTaskTitle("  Revise abstract  ")
    ).toBe("revise abstract");
  });

  it("collapses repeated internal spaces", () => {
    expect(
      normalizeTaskTitle("Revise   related    literature")
    ).toBe("revise related literature");
  });

  it("normalizes tabs and line breaks", () => {
    expect(
      normalizeTaskTitle("Revise\trelated\nliterature")
    ).toBe("revise related literature");
  });

  it("handles null and undefined values", () => {
    expect(normalizeTaskTitle(null)).toBe("");
    expect(normalizeTaskTitle(undefined)).toBe("");
  });

  it("preserves meaningful punctuation", () => {
    expect(
      normalizeTaskTitle("Revise Chapter 1: Introduction")
    ).toBe("revise chapter 1: introduction");
  });
});

/* ==========================================
   TITLE VALIDATION
========================================== */

describe("Task title validation", () => {
  it("accepts a valid title", () => {
    expect(
      validateTaskTitle("Update methodology")
    ).toBe("");
  });

  it("rejects an empty title", () => {
    expect(
      validateTaskTitle("")
    ).toBe("Enter a task title.");
  });

  it("rejects whitespace-only titles", () => {
    expect(
      validateTaskTitle(" \t\n ")
    ).toBe("Enter a task title.");
  });

  it("rejects a null title", () => {
    expect(
      validateTaskTitle(null)
    ).toBe("Enter a task title.");
  });

  it("accepts the maximum title length", () => {
    expect(
      validateTaskTitle(
        "A".repeat(MAX_TASK_TITLE_LENGTH)
      )
    ).toBe("");
  });

  it("rejects titles exceeding the maximum length", () => {
    expect(
      validateTaskTitle(
        "A".repeat(MAX_TASK_TITLE_LENGTH + 1)
      )
    ).toBe(
      "Task titles cannot exceed 200 characters."
    );
  });

  it("validates title length after trimming", () => {
    expect(
      validateTaskTitle(
        `  ${"A".repeat(MAX_TASK_TITLE_LENGTH)}  `
      )
    ).toBe("");
  });
});

/* ==========================================
   DESCRIPTION VALIDATION
========================================== */

describe("Task description validation", () => {
  it("accepts an empty optional description", () => {
    expect(
      validateTaskDescription("")
    ).toBe("");
  });

  it("accepts a null optional description", () => {
    expect(
      validateTaskDescription(null)
    ).toBe("");
  });

  it("accepts the maximum description length", () => {
    expect(
      validateTaskDescription(
        "A".repeat(MAX_TASK_DESCRIPTION_LENGTH)
      )
    ).toBe("");
  });

  it("rejects oversized descriptions", () => {
    expect(
      validateTaskDescription(
        "A".repeat(MAX_TASK_DESCRIPTION_LENGTH + 1)
      )
    ).toBe(
      "Task descriptions cannot exceed 5000 characters."
    );
  });
});

/* ==========================================
   DUPLICATE TASK DETECTION
========================================== */

describe("Duplicate task detection", () => {
  const findDuplicate = (overrides = {}) =>
    findDuplicateTask({
      tasks: [createTask()],
      projectId: PROJECT_ID,
      componentId: SECTION_ID,
      title: "Revise related literature",
      ...overrides,
    });

  it("detects an identical title in the same section", () => {
    expect(findDuplicate()?.id).toBe("501");
  });

  it("detects duplicates regardless of capitalization", () => {
    expect(
      findDuplicate({
        title: "REVISE RELATED LITERATURE",
      })?.id
    ).toBe("501");
  });

  it("detects duplicates regardless of extra whitespace", () => {
    expect(
      findDuplicate({
        title: "  Revise   related literature  ",
      })?.id
    ).toBe("501");
  });

  it("allows different titles in the same section", () => {
    expect(
      findDuplicate({
        title: "Update methodology",
      })
    ).toBeNull();
  });

  it("allows the same title in another section", () => {
    expect(
      findDuplicate({
        componentId: "1002",
      })
    ).toBeNull();
  });

  it("allows the same title in another project", () => {
    expect(
      findDuplicate({
        projectId: "102",
      })
    ).toBeNull();
  });

  it("allows reuse of archived task titles", () => {
    expect(
      findDuplicate({
        tasks: [
          createTask({
            archived: true,
          }),
        ],
      })
    ).toBeNull();
  });

  it("rejects duplicates of completed tasks", () => {
    expect(
      findDuplicate({
        tasks: [
          createTask({
            status: "Done",
          }),
        ],
      })?.id
    ).toBe("501");
  });

  it("detects duplicates across different feedback records", () => {
    expect(
      findDuplicate({
        tasks: [
          createTask({
            feedbackId: "701",
          }),
          createTask({
            id: "502",
            feedbackId: "702",
            title: "Update methodology",
          }),
        ],
        title: "Update methodology",
      })?.id
    ).toBe("502");
  });

  it("supports numeric and string identifiers", () => {
    expect(
      findDuplicate({
        projectId: 101,
        componentId: 1001,
      })?.id
    ).toBe("501");
  });

  it("excludes the task currently being edited", () => {
    expect(
      findDuplicate({
        excludeTaskId: 501,
      })
    ).toBeNull();
  });

  it("ignores null records", () => {
    expect(
      findDuplicate({
        tasks: [
          null,
          undefined,
          createTask(),
        ],
      })?.id
    ).toBe("501");
  });

  it("returns null for an empty title", () => {
    expect(
      findDuplicate({
        title: "   ",
      })
    ).toBeNull();
  });

  it("returns null when there are no tasks", () => {
    expect(
      findDuplicate({
        tasks: [],
      })
    ).toBeNull();
  });
});

/* ==========================================
   COMPLETE TASK DRAFT VALIDATION
========================================== */

describe("Task draft validation", () => {
  it("accepts a valid unique task", () => {
    expect(validate()).toBe("");
  });

  it("rejects duplicate task creation", () => {
    expect(
      validate({
        title: "Revise related literature",
      })
    ).toContain(
      "already exists in this section"
    );
  });

  it("rejects duplicate titles with different formatting", () => {
    expect(
      validate({
        title: " REVISE   RELATED LITERATURE ",
      })
    ).toContain(
      "already exists in this section"
    );
  });

  it("allows an unchanged title during metadata editing", () => {
    expect(
      validate({
        title: "Revise related literature",
        excludeTaskId: "501",
        previousTitle: "Revise related literature",
        description: "Updated instructions.",
      })
    ).toBe("");
  });

  it("allows normalized-equivalent titles during editing", () => {
    expect(
      validate({
        title: " REVISE  RELATED LITERATURE ",
        excludeTaskId: "501",
        previousTitle: "Revise related literature",
      })
    ).toBe("");
  });

  it("allows metadata edits on legacy duplicate tasks", () => {
    expect(
      validate({
        tasks: [
          createTask(),
          createTask({
            id: "502",
          }),
        ],
        title: "Revise related literature",
        excludeTaskId: "501",
        previousTitle: "Revise related literature",
        description: "Updated description.",
      })
    ).toBe("");
  });

  it("rejects renaming a task to another existing title", () => {
    expect(
      validate({
        tasks: [
          createTask(),
          createTask({
            id: "502",
            title: "Update methodology",
          }),
        ],
        title: "Update methodology",
        excludeTaskId: "501",
        previousTitle: "Revise related literature",
      })
    ).toContain(
      "already exists in this section"
    );
  });

  it("allows renaming a task to a unique title", () => {
    expect(
      validate({
        title: "Rewrite research objectives",
        excludeTaskId: "501",
        previousTitle: "Revise related literature",
      })
    ).toBe("");
  });

  it("allows a previously archived title", () => {
    expect(
      validate({
        tasks: [
          createTask({
            archived: true,
          }),
        ],
        title: "Revise related literature",
      })
    ).toBe("");
  });

  it("rejects duplicates among pending batch tasks", () => {
    const pendingTasks = [
      createTask({
        id: undefined,
        title: "Rewrite abstract",
      }),
    ];

    expect(
      validate({
        tasks: pendingTasks,
        title: "REWRITE   ABSTRACT",
      })
    ).toContain(
      "already exists in this section"
    );
  });

  it("rejects an invalid title before duplicate checking", () => {
    expect(
      validate({
        title: " ",
      })
    ).toBe("Enter a task title.");
  });

  it("rejects oversized descriptions even for unchanged titles", () => {
    expect(
      validate({
        title: "Revise related literature",
        excludeTaskId: "501",
        previousTitle: "Revise related literature",
        description: "A".repeat(
          MAX_TASK_DESCRIPTION_LENGTH + 1
        ),
      })
    ).toBe(
      "Task descriptions cannot exceed 5000 characters."
    );
  });

  it("rejects oversized titles even during metadata editing", () => {
    const title = "A".repeat(
      MAX_TASK_TITLE_LENGTH + 1
    );

    expect(
      validate({
        title,
        previousTitle: title,
        excludeTaskId: "501",
      })
    ).toBe(
      "Task titles cannot exceed 200 characters."
    );
  });

  it("does not bypass duplicate checking without an excluded task", () => {
    expect(
      validate({
        title: "Revise related literature",
        previousTitle: "Revise related literature",
      })
    ).toContain(
      "already exists in this section"
    );
  });

  it("does not modify existing task records", () => {
    const tasks = [
      Object.freeze(createTask()),
    ];

    Object.freeze(tasks);

    expect(
      validate({
        tasks,
        title: "New revision task",
      })
    ).toBe("");

    expect(tasks).toHaveLength(1);

    expect(tasks[0].title).toBe(
      "Revise related literature"
    );
  });
});

/* ==========================================
   VALIDATION ERROR MESSAGE
========================================== */

describe("Duplicate task error messages", () => {
  it("identifies the conflicting title", () => {
    expect(
      duplicateTaskMessage("  Rewrite abstract  ")
    ).toBe(
      'A task named "Rewrite abstract" ' +
      "already exists in this section. " +
      "Use the existing task or enter a different title."
    );
  });
});
