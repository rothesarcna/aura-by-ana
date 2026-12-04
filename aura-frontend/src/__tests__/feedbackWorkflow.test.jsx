import {
  cleanup,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import {
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import App from "../App";

import { installFakeServer } from "./fakeServer";

import {
  TEST_USER,
  TEST_PROJECT_ID,
} from "./testFixtures";

import { projectApi } from "../services/projectApi";

describe("feedback lifecycle UI workflow", () => {
  const pid = TEST_PROJECT_ID;

  let server;
  let section;
  let feedback;

  const originalText =
    "Organize the literature review by theme.";

  const revisedText =
    "Organize studies and identify research gaps.";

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

    section = await projectApi.createComponent(
      pid,
      {
        name: "Chapter 2: Literature Review",
        type: "Chapter",
        description: "Research literature",
        dueDate: "2027-12-01",
      }
    );

    feedback = await projectApi.createFeedback(
      pid,
      {
        componentId: Number(section.id),
        type: "Feedback",
        text: originalText,
        givenBy: "Research Adviser",
      }
    );

    localStorage.setItem(
      `aura_remote_v1:${TEST_USER.id}`,
      JSON.stringify({
        selectedId: String(pid),
      })
    );
  });

  function openFeedback(id = feedback.id) {
    cleanup();

    window.history.pushState(
      {},
      "",
      `/dashboard/feedback/details?id=${id}`
    );

    return render(<App />);
  }

  async function createTask(
    item = feedback,
    status = "To Do"
  ) {
    return projectApi.createFeedbackTask(
      pid,
      item.id,
      {
        title: "Revise literature",
        description: "Address adviser instructions",
        priority: "Medium",
        status,
      }
    );
  }

  async function createVersion() {
    return projectApi.reviseFeedback(
      pid,
      feedback.id,
      {
        text: revisedText,
        reason: "Updated adviser instructions",
      }
    );
  }

  function rawFeedback(id = feedback.id) {
    return server.feedback.find(
      (item) =>
        String(item.id) === String(id)
    );
  }

  function rawTask(id) {
    return server.tasks.find(
      (item) =>
        String(item.id) === String(id)
    );
  }

  async function waitForFeedback(
    text = originalText
  ) {
    return screen.findByText(
      text,
      {
        selector: "p.fb-text",
      }
    );
  }

  // ==========================================
  // 1. OPEN FEEDBACK
  // ==========================================

  it("allows creating actions on open feedback", async () => {
    openFeedback();

    await waitForFeedback();

    await userEvent.setup().click(await screen.findByRole("button", { name: "Create manually" }));

    expect(
      await screen.findByPlaceholderText(
        /Rewrite the research objectives/
      )
    ).toBeEnabled();

    expect(
      screen.getByRole("button", {
        name: "Add manual action",
      })
    ).toBeEnabled();

    expect(
      screen.getByRole("button", {
        name: "Mark as resolved",
      })
    ).toBeEnabled();
  });

  // ==========================================
  // 2. UNFINISHED LINKED TASKS
  // ==========================================

  it("disables feedback resolution while linked tasks are unfinished", async () => {
    await createTask();

    openFeedback();

    await waitForFeedback();

    expect(
      screen.getByRole("button", {
        name: "Mark as resolved",
      })
    ).toBeDisabled();

    expect(
      await screen.findByText(
        /unfinished linked task/i
      )
    ).toBeInTheDocument();

    expect(
      rawFeedback().status
    ).toBe("Open");
  });

  // ==========================================
  // 3. COMPLETION AND RESOLUTION
  // ==========================================

  it("enables resolution after completing the linked task", async () => {
    const ui = userEvent.setup();

    const task = await createTask();

    openFeedback();

    await waitForFeedback();

    const statusSelect =
      await screen.findByLabelText(
        "Status for Revise literature"
      );

    await ui.selectOptions(
      statusSelect,
      "Done"
    );

    await waitFor(() => {
      expect(
        rawTask(task.id).status
      ).toBe("Done");

      expect(
        screen.getByRole("button", {
          name: "Mark as resolved",
        })
      ).toBeEnabled();
    });

    expect(
      rawFeedback().status
    ).toBe("Open");

    await ui.click(
      screen.getByRole("button", {
        name: "Mark as resolved",
      })
    );

    await waitFor(() => {
      expect(
        rawFeedback().status
      ).toBe("Resolved");

      expect(
        screen.getByRole("button", {
          name: "Reopen",
        })
      ).toBeEnabled();
    });
  });

  // ==========================================
  // 4. RESOLVED FEEDBACK RESTRICTIONS
  // ==========================================

  it("hides new action creation on resolved feedback", async () => {
    await projectApi.setFeedbackStatus(
      pid,
      feedback.id,
      "Resolved"
    );

    openFeedback();

    await waitForFeedback();

    expect(
      screen.queryByPlaceholderText(
        /Rewrite the research objectives/
      )
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("button", {
        name: "Add manual action",
      })
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Reopen",
      })
    ).toBeEnabled();
  });

  // ==========================================
  // 5. MANUAL REOPENING
  // ==========================================

  it("restores action creation after reopening feedback", async () => {
    const ui = userEvent.setup();

    await projectApi.setFeedbackStatus(
      pid,
      feedback.id,
      "Resolved"
    );

    openFeedback();

    await waitForFeedback();

    await ui.click(
      screen.getByRole("button", {
        name: "Reopen",
      })
    );

    await userEvent.setup().click(await screen.findByRole("button", { name: "Create manually" }));

    expect(
      await screen.findByPlaceholderText(
        /Rewrite the research objectives/
      )
    ).toBeEnabled();

    expect(
      rawFeedback().status
    ).toBe("Open");

    expect(
      rawFeedback().resolvedAt
    ).toBeNull();
  });

  // ==========================================
  // 6. HISTORICAL FEEDBACK RESTRICTIONS
  // ==========================================

  it("preserves historical instructions and hides editing controls", async () => {
    await createVersion();

    openFeedback(feedback.id);

    await waitForFeedback();

    expect(
      await screen.findByText(
        /This is a historical feedback version/i
      )
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("button", {
        name: "Mark as resolved",
      })
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("button", {
        name: "Reopen",
      })
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("button", {
        name: /Instructions changed/i,
      })
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("button", {
        name: "Reply",
        exact: true,
      })
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("button", {
        name: "Add manual action",
      })
    ).not.toBeInTheDocument();

    expect(
      rawFeedback().text
    ).toBe(originalText);

    expect(
      rawFeedback().status
    ).toBe("Superseded");
  });

  // ==========================================
  // 7. VERSION NAVIGATION
  // ==========================================

  it("navigates from historical feedback to the latest version", async () => {
    const ui = userEvent.setup();

    const latest = await createVersion();

    openFeedback(feedback.id);

    await waitForFeedback();

    await ui.click(
      await screen.findByRole("button", {
        name: "View the latest version",
      })
    );

    await waitForFeedback(revisedText);

    await ui.click(await screen.findByRole("button", { name: "Create manually" }));

    expect(
      screen.queryByText(
        /This is a historical feedback version/i
      )
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Add manual action",
      })
    ).toBeEnabled();

    expect(
      rawFeedback(latest.id).status
    ).toBe("Open");

    expect(
      rawFeedback().status
    ).toBe("Superseded");
  });

  // ==========================================
  // 8. CROSS-VERSION TASK REOPENING
  // ==========================================

  it("reopens resolved feedback when a historical task requires further work", async () => {
    const ui = userEvent.setup();

    const task = await createTask(
      feedback,
      "Done"
    );

    const latest = await createVersion();

    await projectApi.setFeedbackStatus(
      pid,
      latest.id,
      "Resolved"
    );

    openFeedback(latest.id);

    await waitForFeedback(revisedText);

    expect(
      await screen.findByText(
        "Linked to another version"
      )
    ).toBeInTheDocument();

    await ui.selectOptions(
      screen.getByLabelText(
        "Status for Revise literature"
      ),
      "Needs Clarification"
    );

    await waitFor(() => {
      expect(
        rawTask(task.id).status
      ).toBe("Needs Clarification");

      expect(
        rawFeedback(latest.id).status
      ).toBe("Open");

      expect(
        screen.getByRole("button", {
          name: "Mark as resolved",
        })
      ).toBeDisabled();
    });

    expect(
      rawFeedback(latest.id).resolvedAt
    ).toBeNull();

    expect(
      rawFeedback().status
    ).toBe("Superseded");

    expect(
      String(rawTask(task.id).feedbackId)
    ).toBe(feedback.id);
  });

  // ==========================================
  // 9. APPROVED SECTION RESTRICTIONS
  // ==========================================

  it("prevents adding, reopening and archiving tasks in approved sections", async () => {
    const task = await createTask(
      feedback,
      "Done"
    );

    // Arrange an approved section directly.
    // Adviser approval authorization is covered
    // separately in the submission workflow.
    const rawSection = server.components.find(
      (item) =>
        String(item.id) === String(section.id)
    );

    rawSection.status = "Approved";

    openFeedback();

    await waitForFeedback();

    expect(
      await screen.findByText(
        "Revise literature",
        {
          selector: "strong",
        }
      )
    ).toBeInTheDocument();

    expect(
      screen.queryByPlaceholderText(
        /Rewrite the research objectives/
      )
    ).not.toBeInTheDocument();

    expect(
      screen.queryByLabelText(
        "Status for Revise literature"
      )
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("button", {
        name: "Archive",
        exact: true,
      })
    ).not.toBeInTheDocument();

    expect(
      rawTask(task.id).status
    ).toBe("Done");

    expect(
      rawTask(task.id).archived
    ).toBeFalsy();
  });
});
