
import {
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { installFakeServer } from "./fakeServer";
import { TEST_PROJECT_ID } from "./testFixtures";
import { projectApi } from "../services/projectApi";

describe("Task duplicate API integration", () => {
  const pid = TEST_PROJECT_ID;

  let server;
  let section;

  beforeEach(async () => {
    server = installFakeServer({
      authenticated: true,
      seeded: true,
    });

    server.components = server.components.filter(
      (item) => item.projectId !== pid
    );

    server.tasks = server.tasks.filter(
      (item) => item.projectId !== pid
    );

    server.feedback = server.feedback.filter(
      (item) => item.projectId !== pid
    );

    server.history = server.history.filter(
      (item) => item.projectId !== pid
    );

    section = await createSection("Chapter 2");
  });

  async function createSection(name) {
    return projectApi.createComponent(pid, {
      name,
      type: "Chapter",
      description: "Academic project section",
      dueDate: "2027-12-01",
    });
  }

  async function createFeedback(
    text = "Improve the related literature."
  ) {
    return projectApi.createFeedback(pid, {
      componentId: Number(section.id),
      type: "Feedback",
      text,
      givenBy: "Research Adviser",
    });
  }

  async function createTask(
    title,
    overrides = {}
  ) {
    return projectApi.createTask(pid, {
      componentId: Number(section.id),
      title,
      description: "Address the revision requirements.",
      priority: "Medium",
      status: "To Do",
      ...overrides,
    });
  }

  async function createLinkedTask(
    feedback,
    title,
    overrides = {}
  ) {
    return projectApi.createFeedbackTask(
      pid,
      feedback.id,
      {
        title,
        description: "Address adviser instructions.",
        priority: "Medium",
        status: "To Do",
        ...overrides,
      }
    );
  }

  async function workspace() {
    return projectApi.loadWorkspace(pid);
  }

  async function getTask(id) {
    const data = await workspace();

    return data.tasks.find(
      (item) => String(item.id) === String(id)
    );
  }

  async function getSection() {
    const data = await workspace();

    return data.components.find(
      (item) =>
        String(item.id) === String(section.id)
    );
  }

  async function getSectionTasks() {
    const data = await workspace();

    return data.tasks.filter(
      (item) =>
        String(item.componentId) ===
        String(section.id)
    );
  }

  async function expectBadRequest(request) {
    await expect(request).rejects.toMatchObject({
      response: {
        status: 400,
      },
    });
  }

  async function expectDuplicate(request) {
    await expect(request).rejects.toMatchObject({
      response: {
        status: 400,
        data: expect.objectContaining({
          error: expect.stringContaining(
            "already exists in this section"
          ),
        }),
      },
    });
  }

  /* ==========================================
     TASK CREATION
  ========================================== */

  it("rejects identical task titles in the same section", async () => {
    await createTask("Revise abstract");

    await expectDuplicate(
      createTask("Revise abstract")
    );

    expect(
      await getSectionTasks()
    ).toHaveLength(1);
  });

  it("rejects duplicate titles with different capitalization", async () => {
    await createTask("Revise abstract");

    await expectDuplicate(
      createTask("REVISE ABSTRACT")
    );

    expect(
      await getSectionTasks()
    ).toHaveLength(1);
  });

  it("rejects duplicate titles with additional whitespace", async () => {
    await createTask("Revise related literature");

    await expectDuplicate(
      createTask(
        "  Revise   related   literature  "
      )
    );

    expect(
      await getSectionTasks()
    ).toHaveLength(1);
  });

  it("allows different titles in the same section", async () => {
    await createTask("Revise abstract");
    await createTask("Update methodology");

    expect(
      await getSectionTasks()
    ).toHaveLength(2);
  });

  it("allows identical titles in different sections", async () => {
    const otherSection =
      await createSection("Chapter 3");

    const first =
      await createTask("Improve references");

    const second = await createTask(
      "Improve references",
      {
        componentId: Number(otherSection.id),
      }
    );

    expect(first.id).not.toBe(second.id);

    expect(first.componentId).toBe(section.id);

    expect(second.componentId).toBe(
      otherSection.id
    );
  });

  it("rejects duplicates of completed tasks", async () => {
    await createTask("Revise abstract", {
      status: "Done",
    });

    await expectDuplicate(
      createTask("Revise abstract")
    );

    expect(
      await getSectionTasks()
    ).toHaveLength(1);

    expect(
      (await getSection()).progress
    ).toBe(100);
  });

  it("allows reuse of an archived task title", async () => {
    const original =
      await createTask("Revise abstract");

    await projectApi.deleteTask(
      pid,
      original.id
    );

    const replacement =
      await createTask("Revise abstract");

    expect(replacement.id).not.toBe(original.id);

    expect(
      await getTask(original.id)
    ).toBeUndefined();

    expect(
      await getSectionTasks()
    ).toHaveLength(1);
  });

  /* ==========================================
     FEEDBACK-LINKED TASKS
  ========================================== */

  it("rejects duplicate titles linked to the same feedback", async () => {
    const feedback = await createFeedback();

    await createLinkedTask(
      feedback,
      "Revise abstract"
    );

    await expectDuplicate(
      createLinkedTask(
        feedback,
        "REVISE ABSTRACT"
      )
    );

    expect(
      await getSectionTasks()
    ).toHaveLength(1);
  });

  it("rejects duplicate titles across different feedback records", async () => {
    const first = await createFeedback(
      "Improve the abstract."
    );

    const second = await createFeedback(
      "Clarify the research objectives."
    );

    await createLinkedTask(
      first,
      "Revise abstract"
    );

    await expectDuplicate(
      createLinkedTask(
        second,
        "Revise abstract"
      )
    );

    expect(
      await getSectionTasks()
    ).toHaveLength(1);
  });

  it("rejects a linked task matching an existing general task", async () => {
    const feedback = await createFeedback();

    await createTask("Revise abstract");

    await expectDuplicate(
      createLinkedTask(
        feedback,
        "Revise abstract"
      )
    );

    expect(
      await getSectionTasks()
    ).toHaveLength(1);
  });

  it("rejects a general task matching an existing linked task", async () => {
    const feedback = await createFeedback();

    await createLinkedTask(
      feedback,
      "Revise abstract"
    );

    await expectDuplicate(
      createTask("Revise abstract")
    );

    expect(
      await getSectionTasks()
    ).toHaveLength(1);
  });

  it("rejects duplicates across feedback versions", async () => {
    const original = await createFeedback();

    const task = await createLinkedTask(
      original,
      "Revise related literature"
    );

    const latest = await projectApi.reviseFeedback(
      pid,
      original.id,
      {
        text: "Organize studies by theme.",
        reason: "Updated adviser instructions.",
      }
    );

    await expectDuplicate(
      createLinkedTask(
        latest,
        "Revise related literature"
      )
    );

    expect(
      (await getTask(task.id)).feedbackId
    ).toBe(original.id);

    expect(
      await getSectionTasks()
    ).toHaveLength(1);
  });

  /* ==========================================
     TASK EDITING
  ========================================== */

  it("allows metadata editing without changing the title", async () => {
    const task =
      await createTask("Revise abstract");

    await projectApi.updateTask(
      pid,
      task.id,
      {
        title: task.title,
        description: "Updated revision instructions.",
        priority: "High",
      }
    );

    const persisted = await getTask(task.id);

    expect(persisted.title).toBe(task.title);

    expect(persisted.description).toBe(
      "Updated revision instructions."
    );

    expect(persisted.priority).toBe("High");
  });

  it("allows a normalized-equivalent title during editing", async () => {
    const task =
      await createTask("Revise abstract");

    await projectApi.updateTask(
      pid,
      task.id,
      {
        title: "  REVISE   ABSTRACT  ",
        description: "Updated instructions.",
      }
    );

    expect(
      (await getTask(task.id)).description
    ).toBe("Updated instructions.");

    expect(
      await getSectionTasks()
    ).toHaveLength(1);
  });

  it("rejects renaming a task to an existing title", async () => {
    const first =
      await createTask("Revise abstract");

    const second =
      await createTask("Update methodology");

    await expectDuplicate(
      projectApi.updateTask(
        pid,
        second.id,
        {
          title: "REVISE ABSTRACT",
          description: "Conflicting update.",
        }
      )
    );

    expect(
      (await getTask(first.id)).title
    ).toBe("Revise abstract");

    expect(
      (await getTask(second.id)).title
    ).toBe("Update methodology");

    expect(
      (await getTask(second.id)).description
    ).toBe(second.description);
  });

  it("allows renaming a task to a unique title", async () => {
    const task =
      await createTask("Revise abstract");

    await projectApi.updateTask(
      pid,
      task.id,
      {
        title: "Rewrite research objectives",
        description: task.description,
      }
    );

    expect(
      (await getTask(task.id)).title
    ).toBe("Rewrite research objectives");
  });

  it("preserves task relationships during metadata editing", async () => {
    const feedback = await createFeedback();

    const task = await createLinkedTask(
      feedback,
      "Revise abstract",
      {
        status: "Done",
      }
    );

    await projectApi.updateTask(
      pid,
      task.id,
      {
        title: "Improve abstract",
        description: "Updated instructions.",
        priority: "High",
      }
    );

    const persisted = await getTask(task.id);

    expect(persisted.feedbackId).toBe(
      feedback.id
    );

    expect(persisted.componentId).toBe(
      section.id
    );

    expect(persisted.projectId).toBe(
      String(pid)
    );

    expect(persisted.status).toBe("Done");

    expect(persisted.completedAt).toBe(
      task.completedAt
    );
  });

  /* ==========================================
     INPUT VALIDATION
  ========================================== */

  it("rejects empty task titles", async () => {
    await expectBadRequest(
      createTask("")
    );

    expect(
      await getSectionTasks()
    ).toHaveLength(0);
  });

  it("rejects whitespace-only task titles", async () => {
    await expectBadRequest(
      createTask("   ")
    );

    expect(
      await getSectionTasks()
    ).toHaveLength(0);
  });

  it("rejects oversized task titles", async () => {
    await expectBadRequest(
      createTask("A".repeat(201))
    );

    expect(
      await getSectionTasks()
    ).toHaveLength(0);
  });

  it("rejects oversized task descriptions", async () => {
    await expectBadRequest(
      createTask("Revise abstract", {
        description: "A".repeat(5001),
      })
    );

    expect(
      await getSectionTasks()
    ).toHaveLength(0);
  });

  it("rejects invalid titles during editing", async () => {
    const task =
      await createTask("Revise abstract");

    await expectBadRequest(
      projectApi.updateTask(
        pid,
        task.id,
        {
          title: "   ",
        }
      )
    );

    expect(
      (await getTask(task.id)).title
    ).toBe("Revise abstract");
  });

  /* ==========================================
     WORKFLOW CONSISTENCY
  ========================================== */

  it("preserves section progress after duplicate rejection", async () => {
    await createTask("Revise abstract", {
      status: "Done",
    });

    await createTask("Update methodology");

    const before = await getSection();

    expect(before.progress).toBe(50);

    await expectDuplicate(
      createTask("Revise abstract")
    );

    const after = await getSection();

    expect(after.progress).toBe(
      before.progress
    );

    expect(
      await getSectionTasks()
    ).toHaveLength(2);
  });

  it("preserves feedback statistics after duplicate rejection", async () => {
    const feedback = await createFeedback();

    await createLinkedTask(
      feedback,
      "Revise abstract",
      {
        status: "Done",
      }
    );

    const before = (await workspace())
      .feedbackAll.find(
        (item) => item.id === feedback.id
      );

    await expectDuplicate(
      createLinkedTask(
        feedback,
        "Revise abstract"
      )
    );

    const after = (await workspace())
      .feedbackAll.find(
        (item) => item.id === feedback.id
      );

    expect(after.totalTaskCount).toBe(
      before.totalTaskCount
    );

    expect(after.completedTaskCount).toBe(
      before.completedTaskCount
    );

    expect(after.openTaskCount).toBe(
      before.openTaskCount
    );

    expect(after.status).toBe(before.status);
  });

  it("does not create history entries for rejected duplicates", async () => {
    await createTask("Revise abstract");

    const before =
      (await workspace()).history.length;

    await expectDuplicate(
      createTask("Revise abstract")
    );

    const after =
      (await workspace()).history.length;

    expect(after).toBe(before);
  });
});
