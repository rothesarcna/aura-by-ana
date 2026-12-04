
import {
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { installFakeServer } from "./fakeServer";
import { TEST_PROJECT_ID } from "./testFixtures";
import { projectApi } from "../services/projectApi";

describe("feedback lifecycle API integration", () => {
  let server;
  let section;
  let taskSequence;

  const pid = TEST_PROJECT_ID;

  beforeEach(async () => {
    taskSequence = 0;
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

    section = await projectApi.createComponent(pid, {
      name: "Chapter 2",
      type: "Chapter",
      description: "Literature review",
      dueDate: "2027-12-01",
    });
  });

  async function workspace() {
    return projectApi.loadWorkspace(pid);
  }

  async function createFeedback(
    text = "Organize the literature by theme."
  ) {
    return projectApi.createFeedback(pid, {
      componentId: Number(section.id),
      type: "Feedback",
      text,
      givenBy: "Research Adviser",
    });
  }

  async function createVersion(feedback) {
    return projectApi.reviseFeedback(
      pid,
      feedback.id,
      {
        text: "Organize studies and identify research gaps.",
        reason: "Updated adviser instructions",
      }
    );
  }

  async function createTask(
    feedback,
    status = "To Do"
  ) {
    return projectApi.createFeedbackTask(
      pid,
      feedback.id,
      {
        title: `Revise related literature ${++taskSequence}`,
        description: "Address adviser instructions",
        priority: "Medium",
        status,
      }
    );
  }

  async function getFeedback(id) {
    const data = await workspace();

    return data.feedbackAll.find(
      (item) => String(item.id) === String(id)
    );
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

  // ==========================================
  // 1. FEEDBACK CREATION
  // ==========================================

  it("creates feedback with correct section and project relationships", async () => {
    const feedback = await createFeedback();

    expect(feedback.status).toBe("Open");
    expect(feedback.version).toBe(1);
    expect(feedback.componentId).toBe(section.id);
    expect(feedback.projectId).toBe(String(pid));
    expect(feedback.totalTaskCount).toBe(0);
    expect(feedback.openTaskCount).toBe(0);

    const persisted = await getFeedback(feedback.id);

    expect(persisted.text).toBe(
      "Organize the literature by theme."
    );
  });

  // ==========================================
  // 2. LINKED TASK CREATION
  // ==========================================

  it("creates linked tasks and synchronizes feedback statistics", async () => {
    const feedback = await createFeedback();

    const first = await createTask(feedback);
    const second = await createTask(feedback, "Done");

    expect(first.feedbackId).toBe(feedback.id);
    expect(first.componentId).toBe(section.id);
    expect(first.projectId).toBe(String(pid));

    expect(second.completedAt).toBeTruthy();

    const persisted = await getFeedback(feedback.id);

    expect(persisted.totalTaskCount).toBe(2);
    expect(persisted.completedTaskCount).toBe(1);
    expect(persisted.openTaskCount).toBe(1);

    expect((await getSection()).progress).toBe(50);
  });

  // ==========================================
  // 3. FEEDBACK VERSIONING
  // ==========================================

  it("preserves historical feedback and original task relationships", async () => {
    const original = await createFeedback();

    const task = await createTask(original);

    const latest = await createVersion(original);

    expect(latest.id).not.toBe(original.id);
    expect(latest.version).toBe(2);
    expect(latest.previousFeedbackId).toBe(original.id);

    const historical = await getFeedback(original.id);

    expect(historical.status).toBe("Superseded");

    expect(historical.text).toBe(
      "Organize the literature by theme."
    );

    expect(historical.supersededById).toBe(latest.id);

    expect(
      (await getTask(task.id)).feedbackId
    ).toBe(original.id);

    expect(
      (await getFeedback(latest.id)).openTaskCount
    ).toBe(1);
  });

  // ==========================================
  // 4. CROSS-VERSION RESOLUTION
  // ==========================================

  it("blocks resolution until historical linked tasks are completed", async () => {
    const original = await createFeedback();

    const task = await createTask(original);

    const latest = await createVersion(original);

    await expect(
      projectApi.setFeedbackStatus(
        pid,
        latest.id,
        "Resolved"
      )
    ).rejects.toMatchObject({
      response: {
        status: 400,
      },
    });

    await projectApi.setTaskStatus(
      pid,
      task.id,
      "Done"
    );

    expect(
      (await getFeedback(latest.id)).status
    ).toBe("Open");

    const resolved = await projectApi.setFeedbackStatus(
      pid,
      latest.id,
      "Resolved"
    );

    expect(resolved.status).toBe("Resolved");
    expect(resolved.openTaskCount).toBe(0);
    expect(resolved.resolvedAt).toBeTruthy();
  });

  // ==========================================
  // 5. AUTOMATIC REOPENING
  // ==========================================

  it("reopens the latest feedback when a historical task is reopened", async () => {
    const original = await createFeedback();

    const task = await createTask(original, "Done");

    const latest = await createVersion(original);

    await projectApi.setFeedbackStatus(
      pid,
      latest.id,
      "Resolved"
    );

    const reopened = await projectApi.setTaskStatus(
      pid,
      task.id,
      "In Progress"
    );

    expect(reopened.completedAt).toBeNull();
    expect(reopened.feedbackId).toBe(original.id);

    const current = await getFeedback(latest.id);

    expect(current.status).toBe("Open");
    expect(current.resolvedAt).toBeNull();
    expect(current.openTaskCount).toBe(1);

    expect(
      (await getFeedback(original.id)).status
    ).toBe("Superseded");

    expect((await getSection()).progress).toBe(0);
  });

  // ==========================================
  // 6. HISTORICAL FEEDBACK IMMUTABILITY
  // ==========================================

  it("rejects changes and new tasks on superseded feedback", async () => {
    const original = await createFeedback();

    await createVersion(original);

    await expect(
      projectApi.setFeedbackStatus(
        pid,
        original.id,
        "Open"
      )
    ).rejects.toMatchObject({
      response: {
        status: 400,
      },
    });

    await expect(
      createTask(original)
    ).rejects.toMatchObject({
      response: {
        status: 400,
      },
    });

    await expect(
      projectApi.addReply(
        pid,
        original.id,
        "Attempt to modify historical feedback."
      )
    ).rejects.toMatchObject({
      response: {
        status: 400,
      },
    });

    expect(
      (await getFeedback(original.id)).status
    ).toBe("Superseded");
  });

  // ==========================================
  // 7. NEEDS CLARIFICATION STATUS
  // ==========================================

  it("treats Needs Clarification as an unfinished task status", async () => {
    const feedback = await createFeedback();

    const task = await createTask(feedback, "Done");

    const updated = await projectApi.setTaskStatus(
      pid,
      task.id,
      "Needs Clarification"
    );

    expect(updated.status).toBe("Needs Clarification");
    expect(updated.completedAt).toBeNull();

    expect(
      (await getFeedback(feedback.id)).openTaskCount
    ).toBe(1);

    expect((await getSection()).progress).toBe(0);

    await expect(
      projectApi.setFeedbackStatus(
        pid,
        feedback.id,
        "Resolved"
      )
    ).rejects.toMatchObject({
      response: {
        status: 400,
      },
    });
  });

  // ==========================================
  // 8. ARCHIVED TASKS
  // ==========================================

  it("excludes archived tasks from feedback and section progress", async () => {
    const feedback = await createFeedback();

    await createTask(feedback, "Done");

    const unfinished = await createTask(feedback);

    expect((await getSection()).progress).toBe(50);

    await projectApi.deleteTask(
      pid,
      unfinished.id
    );

    expect(
      await getTask(unfinished.id)
    ).toBeUndefined();

    const persisted = await getFeedback(feedback.id);

    expect(persisted.totalTaskCount).toBe(1);
    expect(persisted.completedTaskCount).toBe(1);
    expect(persisted.openTaskCount).toBe(0);

    expect((await getSection()).progress).toBe(100);

    const resolved = await projectApi.setFeedbackStatus(
      pid,
      feedback.id,
      "Resolved"
    );

    expect(resolved.status).toBe("Resolved");
  });

  // ==========================================
  // 9. HISTORICAL REVISION RECORDING
  // ==========================================

 
  it("records revisions against original feedback and task relationships", async () => {
    const original = await createFeedback();

    const task = await createTask(original, "Done");

    await createVersion(original);

    const revision = await projectApi.recordRevision(
      pid,
      {
        taskId: Number(task.id),
        summary: "Reorganized literature by theme.",
      }
    );

    expect(revision.type).toBe("revision");
    expect(revision.componentId).toBe(section.id);
    expect(revision.feedbackId).toBe(original.id);
    expect(revision.taskId).toBe(task.id);

    const rawHistory = server.history.find(
      (item) =>
        String(item.id) === String(revision.id)
    );

    expect(rawHistory).toBeDefined();

    expect(
      String(rawHistory.taskId)
    ).toBe(task.id);

    expect(
      String(rawHistory.feedbackId)
    ).toBe(original.id);

    const data = await workspace();

    const persisted = data.history.find(
      (item) =>
        String(item.id) === String(revision.id)
    );

    expect(persisted).toBeDefined();
    expect(persisted.componentId).toBe(section.id);
    expect(persisted.feedbackId).toBe(original.id);
    expect(persisted.taskId).toBe(task.id);

    expect(
      (await getFeedback(original.id)).status
    ).toBe("Superseded");
  });

  // ==========================================
  // 10. CONFLICTING REVISION RELATIONSHIPS
  // ==========================================

  it("rejects mismatched revision relationships without creating history", async () => {
    const first = await createFeedback();

    const second = await createFeedback(
      "Add more recent references."
    );

    const task = await createTask(first);

    const before = (await workspace()).history.length;

    await expect(
      projectApi.recordRevision(pid, {
        componentId: Number(section.id),
        feedbackId: Number(second.id),
        taskId: Number(task.id),
        summary: "Invalid revision relationship.",
      })
    ).rejects.toMatchObject({
      response: {
        status: 400,
      },
    });

    const after = (await workspace()).history.length;

    expect(after).toBe(before);

    expect(
      (await getTask(task.id)).feedbackId
    ).toBe(first.id);
  });
});
