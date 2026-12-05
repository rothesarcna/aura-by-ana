
import {
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { installFakeServer } from "./fakeServer";
import { TEST_PROJECT_ID } from "./testFixtures";

import {
  projectApi,
  deriveRevisions,
} from "../services/projectApi";

describe("automatic section and project progress", () => {
  let server;
  let sequence;

  beforeEach(() => {
    server = installFakeServer({
      authenticated: true,
      seeded: true,
    });

    sequence = 50000;

    // Isolate the progress scenarios from shared seed data.
    server.components = server.components.filter(
      (component) =>
        component.projectId !== TEST_PROJECT_ID
    );

    server.tasks = server.tasks.filter(
      (task) =>
        task.projectId !== TEST_PROJECT_ID
    );

    server.feedback = server.feedback.filter(
      (feedback) =>
        feedback.projectId !== TEST_PROJECT_ID
    );
  });

  function seedSection(overrides = {}) {
    const section = {
      id: ++sequence,
      projectId: TEST_PROJECT_ID,
      name: `Section ${sequence}`,
      description: "",
      type: "Chapter",
      status: "Pending",
      progress: 87,
      dueDate: "2027-12-01",
      ownerId: null,
      archived: false,
      createdAt: new Date().toISOString(),
      ...overrides,
    };

    server.components.push(section);

    return section;
  }

  function seedTask(section, overrides = {}) {
    const task = {
      id: ++sequence,
      projectId: TEST_PROJECT_ID,
      componentId: section.id,
      feedbackId: null,
      assigneeId: null,
      title: `Task ${sequence}`,
      description: "",
      priority: "Medium",
      status: "To Do",
      dueDate: null,
      completedAt: null,
      archived: false,
      createdAt: new Date().toISOString(),
      ...overrides,
    };

    server.tasks.push(task);

    return task;
  }

  async function workspace() {
    return projectApi.loadWorkspace(
      TEST_PROJECT_ID
    );
  }

  async function getSection(section) {
    const data = await workspace();

    return data.components.find(
      (component) =>
        String(component.id) === String(section.id)
    );
  }

  async function getProject() {
    return projectApi.getProject(
      TEST_PROJECT_ID
    );
  }

  /* ==========================================
     EMPTY PROJECTS AND SECTIONS
  ========================================== */

  it("returns zero progress for an empty project", async () => {
    const project = await getProject();

    expect(project.progress).toBe(0);
  });

  it("ignores legacy progress for a pending section without tasks", async () => {
    const section = seedSection({
      progress: 95,
    });

    const result = await getSection(section);

    expect(result.progress).toBe(0);
    expect(result.totalTaskCount).toBe(0);
    expect(result.completedTaskCount).toBe(0);
    expect(result.openTaskCount).toBe(0);
    expect(result.approvalConflict).toBe(false);

    expect(section.progress).toBe(95);
  });

  it("returns 100 percent for an approved section without tasks", async () => {
    const section = seedSection({
      status: "Approved",
      progress: 12,
    });

    const result = await getSection(section);

    expect(result.progress).toBe(100);
    expect(result.totalTaskCount).toBe(0);
    expect(result.approvalConflict).toBe(false);
  });

  /* ==========================================
     TASK-BASED PROGRESS
  ========================================== */

  it("calculates progress using completed tasks", async () => {
    const section = seedSection();

    seedTask(section, { status: "Done" });
    seedTask(section, { status: "Done" });
    seedTask(section, { status: "To Do" });
    seedTask(section, { status: "In Progress" });

    const result = await getSection(section);

    expect(result.progress).toBe(50);
    expect(result.totalTaskCount).toBe(4);
    expect(result.completedTaskCount).toBe(2);
    expect(result.openTaskCount).toBe(2);
  });

  it("rounds fractional completion percentages", async () => {
    const section = seedSection();

    seedTask(section, { status: "Done" });
    seedTask(section);
    seedTask(section);

    const result = await getSection(section);

    expect(result.progress).toBe(33);
  });

  it("counts only Done tasks as completed", async () => {
    const section = seedSection();

    seedTask(section, { status: "Done" });
    seedTask(section, { status: "To Do" });
    seedTask(section, { status: "In Progress" });
    seedTask(section, {
      status: "Needs Clarification",
    });

    const result = await getSection(section);

    expect(result.progress).toBe(25);
    expect(result.completedTaskCount).toBe(1);
    expect(result.openTaskCount).toBe(3);
  });

  it("counts feedback-linked and general tasks together", async () => {
    const section = seedSection();

    const feedback = {
      id: ++sequence,
      projectId: TEST_PROJECT_ID,
      componentId: section.id,
      type: "Feedback",
      text: "Improve the methodology.",
      status: "Open",
      version: 1,
      createdAt: new Date().toISOString(),
    };

    server.feedback.push(feedback);

    seedTask(section, {
      feedbackId: feedback.id,
      status: "Done",
    });

    seedTask(section, {
      feedbackId: null,
      status: "To Do",
    });

    const result = await getSection(section);

    expect(result.progress).toBe(50);
    expect(result.totalTaskCount).toBe(2);
  });

  /* ==========================================
     LIVE TASK MUTATIONS
  ========================================== */

  it("increases progress when a task is completed", async () => {
    const section = seedSection();
    const task = seedTask(section);

    seedTask(section);

    expect(
      (await getSection(section)).progress
    ).toBe(0);

    await projectApi.setTaskStatus(
      TEST_PROJECT_ID,
      task.id,
      "Done"
    );

    expect(
      (await getSection(section)).progress
    ).toBe(50);
  });

  it("decreases progress when a task is reopened", async () => {
    const section = seedSection();

    const task = seedTask(section, {
      status: "Done",
    });

    expect(
      (await getSection(section)).progress
    ).toBe(100);

    await projectApi.setTaskStatus(
      TEST_PROJECT_ID,
      task.id,
      "To Do"
    );

    expect(
      (await getSection(section)).progress
    ).toBe(0);
  });

  it("recalculates progress when a new task is created", async () => {
    const section = seedSection();

    seedTask(section, {
      status: "Done",
    });

    expect(
      (await getSection(section)).progress
    ).toBe(100);

    await projectApi.createTask(
      TEST_PROJECT_ID,
      {
        componentId: section.id,
        title: "Additional revision",
        description: "",
        priority: "Medium",
        status: "To Do",
      }
    );

    const result = await getSection(section);

    expect(result.progress).toBe(50);
    expect(result.totalTaskCount).toBe(2);
  });

  it("recalculates progress after task archiving", async () => {
    const section = seedSection();

    seedTask(section, {
      status: "Done",
    });

    const unfinished = seedTask(section);

    expect(
      (await getSection(section)).progress
    ).toBe(50);

    await projectApi.deleteTask(
      TEST_PROJECT_ID,
      unfinished.id
    );

    const result = await getSection(section);

    expect(result.progress).toBe(100);
    expect(result.totalTaskCount).toBe(1);
  });

  /* ==========================================
     ARCHIVED RECORDS AND PROJECT ISOLATION
  ========================================== */

  it("excludes archived tasks from progress", async () => {
    const section = seedSection();

    seedTask(section, {
      status: "Done",
    });

    seedTask(section, {
      archived: true,
    });

    const result = await getSection(section);

    expect(result.progress).toBe(100);
    expect(result.totalTaskCount).toBe(1);
  });

  it("excludes archived sections and their tasks", async () => {
    const active = seedSection();

    seedTask(active, {
      status: "Done",
    });

    const archived = seedSection({
      archived: true,
    });

    seedTask(archived);

    const project = await getProject();
    const data = await workspace();

    expect(project.progress).toBe(0);

    expect(
      data.components.some(
        (component) =>
          String(component.id) === String(archived.id)
      )
    ).toBe(false);

    expect(
      data.tasks.some(
        (task) =>
          String(task.componentId) === String(archived.id)
      )
    ).toBe(false);
  });

  it("excludes tasks belonging to another project", async () => {
    const section = seedSection();

    seedTask(section, {
      status: "Done",
    });

    seedTask(section, {
      projectId: 999999,
      status: "To Do",
    });

    const result = await getSection(section);

    expect(result.progress).toBe(100);
    expect(result.totalTaskCount).toBe(1);
  });

  /* ==========================================
     OVERALL PROJECT PROGRESS
  ========================================== */

  it("does not count completed tasks as approved sections", async () => {
    const first = seedSection();
    const second = seedSection();

    seedTask(first, {
      status: "Done",
    });

    for (let index = 0; index < 9; index++) {
      seedTask(second);
    }

    const project = await getProject();

    // Section percentages: 100% and 0%.
    // Overall project progress: 0% until approval.
    // Overall task completion: 10%.
    expect(project.progress).toBe(0);

    const data = await workspace();

    const completed = data.tasks.filter(
      (task) => task.status === "Done"
    ).length;

    expect(data.tasks.length).toBe(10);
    expect(completed).toBe(1);
  });

  it("counts only approved active sections", async () => {
    seedSection({ status: "Approved" });
    const pending = seedSection();
    seedTask(pending, { status: "Done" });
    expect((await getProject()).progress).toBe(50);
  });

  it("includes empty active sections in project progress", async () => {
    const completed = seedSection({ status: "Approved" });

    seedTask(completed, {
      status: "Done",
    });

    seedSection();

    const project = await getProject();

    expect(project.progress).toBe(50);
  });

  /* ==========================================
     MANUAL PROGRESS PROTECTION
  ========================================== */

  it("ignores manual progress during section creation", async () => {
    const result = await projectApi.createComponent(
      TEST_PROJECT_ID,
      {
        name: "Automatic progress section",
        type: "Chapter",
        description: "",
        status: "Pending",
        dueDate: "2027-12-01",
        progress: 100,
      }
    );

    expect(result.progress).toBe(0);

    const stored = server.components.find(
      (component) =>
        String(component.id) === String(result.id)
    );

    expect(stored.progress).toBe(0);
  });

  it("ignores manual progress during section updates", async () => {
    const section = seedSection({
      progress: 13,
    });

    seedTask(section, {
      status: "Done",
    });

    seedTask(section);

    const result = await projectApi.updateComponent(
      TEST_PROJECT_ID,
      section.id,
      {
        name: "Updated section",
        description: "Updated description",
        type: "Chapter",
        dueDate: "2027-12-01",
        progress: 100,
      }
    );

    expect(result.progress).toBe(50);
    expect(section.progress).toBe(13);
  });

  /* ==========================================
     APPROVAL CONFLICTS AND SAFEGUARDS
  ========================================== */

  it("reports legacy approval conflicts accurately", async () => {
    const section = seedSection({
      status: "Approved",
      progress: 100,
    });

    seedTask(section, {
      status: "Done",
    });

    seedTask(section);

    const result = await getSection(section);

    expect(result.progress).toBe(50);
    expect(result.approvalConflict).toBe(true);
    expect(result.openTaskCount).toBe(1);
  });

  it("rejects approval when unfinished tasks exist", async () => {
    const section = seedSection();

    const submission = await projectApi.addSubmission(
      TEST_PROJECT_ID,
      section.id,
      {
        reference: "https://example.com/progress-test",
        notes: "Submission for approval validation.",
      }
    );

    await projectApi.setComponentStatus(
      TEST_PROJECT_ID,
      section.id,
      "Under Review",
      "Review started.",
      submission.id,
      "External Academic Adviser"
    );

    seedTask(section);

    await expect(
      projectApi.setComponentStatus(
        TEST_PROJECT_ID,
        section.id,
        "Approved",
        "Approval requested.",
        submission.id,
        "External Academic Adviser"
      )
    ).rejects.toMatchObject({
      response: {
        status: 400,
      },
    });

    expect(section.status).toBe("Under Review");
  });

  it("rejects resubmission when unfinished tasks exist", async () => {
    const section = seedSection();

    const submission = await projectApi.addSubmission(
      TEST_PROJECT_ID,
      section.id,
      {
        reference: "https://example.com/version-1",
        notes: "Initial submission.",
      }
    );

    await projectApi.setComponentStatus(
      TEST_PROJECT_ID,
      section.id,
      "For Revision",
      "Complete the remaining revision tasks.",
      submission.id,
      "External Academic Adviser"
    );

    seedTask(section);

    await expect(
      projectApi.addSubmission(
        TEST_PROJECT_ID,
        section.id,
        {
          reference: "https://example.com/version-2",
          notes: "Attempted resubmission.",
        }
      )
    ).rejects.toMatchObject({
      response: {
        status: 400,
      },
    });

    expect(section.status).toBe("For Revision");
  });

  it("rejects new tasks under approved sections", async () => {
    const section = seedSection({
      status: "Approved",
    });

    await expect(
      projectApi.createTask(
        TEST_PROJECT_ID,
        {
          componentId: section.id,
          title: "Invalid additional task",
          priority: "Medium",
          status: "To Do",
        }
      )
    ).rejects.toMatchObject({
      response: {
        status: 400,
      },
    });

    expect(
      (await getSection(section)).progress
    ).toBe(100);
  });

  it("rejects reopening tasks under approved sections", async () => {
    const section = seedSection({
      status: "Approved",
    });

    const task = seedTask(section, {
      status: "Done",
    });

    await expect(
      projectApi.setTaskStatus(
        TEST_PROJECT_ID,
        task.id,
        "To Do"
      )
    ).rejects.toMatchObject({
      response: {
        status: 400,
      },
    });

    expect(task.status).toBe("Done");
  });

  it("rejects archiving tasks under approved sections", async () => {
    const section = seedSection({
      status: "Approved",
    });

    const task = seedTask(section, {
      status: "Done",
    });

    await expect(
      projectApi.deleteTask(
        TEST_PROJECT_ID,
        task.id
      )
    ).rejects.toMatchObject({
      response: {
        status: 400,
      },
    });

    expect(task.archived).toBe(false);
  });

  it("allows completing unfinished legacy approved tasks", async () => {
    const section = seedSection({
      status: "Approved",
    });

    const task = seedTask(section);

    expect(
      (await getSection(section)).approvalConflict
    ).toBe(true);

    await projectApi.setTaskStatus(
      TEST_PROJECT_ID,
      task.id,
      "Done"
    );

    const result = await getSection(section);

    expect(result.progress).toBe(100);
    expect(result.approvalConflict).toBe(false);
  });

  /* ==========================================
     REVISION VIEW INTEGRATION
  ========================================== */

  it("preserves automatic progress in derived revision records", async () => {
    const section = seedSection({
      status: "For Revision",
    });

    seedTask(section, {
      status: "Done",
    });

    seedTask(section);

    const data = await workspace();

    const revisions = deriveRevisions(
      data.components,
      data.tasks
    );

    const revision = revisions.find(
      (entry) =>
        String(entry.componentId) === String(section.id)
    );

    expect(revision).toBeDefined();
    expect(revision.progress).toBe(50);
    expect(revision.totalTaskCount).toBe(2);
    expect(revision.completedTaskCount).toBe(1);
    expect(revision.openTaskCount).toBe(1);
    expect(revision.approvalConflict).toBe(false);
  });
});
