import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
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

let server;

beforeEach(() => {
  server = installFakeServer();
});

const open = (path) => {
  window.history.pushState({}, "", path);
  return render(<App />);
};

const reopen = (path) => {
  cleanup();
  return open(path);
};

async function createProjectAndSelect(
  ui,
  title = "Shuttle Tracker"
) {
  open("/dashboard/overview");

  await ui.click(
    await screen.findByRole("button", {
      name: "Create New Project",
    })
  );

  await ui.type(
    screen.getByPlaceholderText(
      "e.g. Campus Shuttle Tracker"
    ),
    title
  );

  await ui.type(
    screen.getByPlaceholderText(
      "e.g. IT 412 - CS4A"
    ),
    "IT 412 - CS4A"
  );

  await ui.click(
    screen.getByRole("button", {
      name: "Create Project",
    })
  );

  await ui.click(
    await screen.findByText(title)
  );

  await screen.findByRole("button", {
    name: /My Projects/,
  });
}

describe("server-backed dashboard", () => {
  /* ========================================
     SESSION AUTHENTICATION
  ======================================== */

  it("restores a session without sending a spoofable user ID", async () => {
    open("/dashboard/overview");

    await screen.findByText("My Projects");

    expect(
      server.requests.length
    ).toBeGreaterThan(0);

    expect(
      server.requests.some(
        (request) =>
          request.url === "/auth/me"
      )
    ).toBe(true);

    expect(
      server.requests.every(
        (request) =>
          !Object.keys(
            request.headers
          ).some(
            (key) =>
              key.toLowerCase() ===
              "x-user-id"
          )
      )
    ).toBe(true);
  });

  /* ========================================
     PROJECT CREATION
  ======================================== */

  it("creates a project on the server and lists it", async () => {
    const ui = userEvent.setup();

    await createProjectAndSelect(ui);

    expect(
      server.projects
    ).toHaveLength(1);

    expect(
      server.projects[0].title
    ).toBe("Shuttle Tracker");

    const projectId =
      server.projects[0].id;

    const members =
      server.members.filter(
        (member) =>
          member.projectId === projectId
      );

    expect(members).toHaveLength(1);

    expect(
      String(members[0].userId)
    ).toBe(
      String(server.projects[0].ownerId)
    );
  });

  /* ========================================
     COMPONENT CREATION AND PERSISTENCE
  ======================================== */

  it("adds a component with a deadline and shows it after a reload", async () => {
    const ui = userEvent.setup();

    await createProjectAndSelect(ui);

    reopen("/dashboard/components/list");

    await ui.click(
      await screen.findByRole("button", {
        name: "+ Add component",
      })
    );

    await ui.type(
      screen.getByPlaceholderText(
        /Chapter 4/
      ),
      "Chapter 2"
    );

    await ui.click(
      screen.getByRole("button", {
        name: "Add component",
      })
    );

    expect(
      await screen.findByText(
        "Due date is required."
      )
    ).toBeInTheDocument();

    expect(
      server.components
    ).toHaveLength(0);

    fireEvent.change(
      screen.getByLabelText(/Due date/),
      {
        target: {
          value: "2026-12-01",
        },
      }
    );

    await ui.click(
      screen.getByRole("button", {
        name: "Add component",
      })
    );

    expect(
      await screen.findByText("Chapter 2")
    ).toBeInTheDocument();

    expect(
      server.components[0]
    ).toMatchObject({
      name: "Chapter 2",
      dueDate: "2026-12-01",
    });

    reopen("/dashboard/components/list");

    expect(
      await screen.findByText("Chapter 2")
    ).toBeInTheDocument();
  });

  /* ========================================
     FEEDBACK AND NEXT ACTION WORKFLOW
  ======================================== */

  it("walks feedback -> linked task -> changed instructions -> recorded change", async () => {
    const ui = userEvent.setup();

    await createProjectAndSelect(ui);

    const projectId =
      server.projects[0].id;

    server.components.push({
      id: 900,
      projectId,
      name: "Chapter 2",
      description: null,
      type: "Chapter",
      status: "Pending",
      dueDate: "2026-12-01",
      progress: 0,
      ownerId: null,
      archived: false,
    });

    reopen("/dashboard/feedback/add");

    /*
     * Select the project section explicitly.
     */

    const sectionSelect =
      await screen.findByLabelText(
        /Project section/
      );

    await ui.selectOptions(
      sectionSelect,
      "900"
    );

    expect(sectionSelect).toHaveValue(
      "900"
    );

    /*
     * Enter the feedback before saving.
     *
     * The previous test incorrectly searched
     * for the feedback text before typing it.
     */

    const feedbackInput =
      await screen.findByPlaceholderText(
        /What needs to change/i
      );

    await ui.type(
      feedbackInput,
      "Group the studies by theme."
    );

    expect(
      feedbackInput
    ).toHaveValue(
      "Group the studies by theme."
    );

    await ui.click(
      screen.getByRole("button", {
        name: "Save",
      })
    );

    /*
     * The application opens feedback details
     * after successfully saving feedback.
     */

    await userEvent.setup().click(await screen.findByRole("button", { name: "Create manually" }));

    const actionInput =
      await screen.findByPlaceholderText(
        /Rewrite the research objectives/
      );

    expect(
      server.feedback
    ).toHaveLength(1);

    expect(
      server.feedback[0]
    ).toMatchObject({
      componentId: 900,
      text: "Group the studies by theme.",
      status: "Open",
      version: 1,
    });

    const originalFeedbackId =
      server.feedback[0].id;

    /*
     * Match the rendered feedback paragraph,
     * not the feedback selection dropdown.
     */

    expect(
      await screen.findByText(
        "Group the studies by theme.",
        { selector: "p.fb-text" }
      )
    ).toBeInTheDocument();

    /* ======================================
       CREATE LINKED NEXT ACTION
    ====================================== */

    await ui.type(
      actionInput,
      "Reorganize section 2.3"
    );

    await ui.click(
      screen.getByRole("button", {
        name: "Add manual action",
      })
    );

    /*
     * Match the displayed task title instead
     * of its duplicate dropdown option.
     */

    expect(
      await screen.findByText(
        "Reorganize section 2.3",
        { selector: "strong" }
      )
    ).toBeInTheDocument();

    expect(
      server.tasks
    ).toHaveLength(1);

    expect(
      server.tasks[0]
    ).toMatchObject({
      title: "Reorganize section 2.3",
      feedbackId: originalFeedbackId,
      componentId: 900,
      status: "To Do",
    });

    const originalTaskId =
      server.tasks[0].id;

    /* ======================================
       CREATE NEW FEEDBACK VERSION
    ====================================== */

    await ui.click(
      screen.getByRole("button", {
        name: "Instructions changed?",
      })
    );

    const instructions =
      screen.getByLabelText(
        /New instructions/
      );

    await ui.clear(instructions);

    await ui.type(
      instructions,
      "Group by theme and state the research gap."
    );

    await ui.click(
      screen.getByRole("button", {
        name: "Save as new version",
      })
    );

    await waitFor(() => {
      expect(
        server.feedback
      ).toHaveLength(2);
    });

    await waitFor(() => {
      expect(
        screen.getByText(
          "Group by theme and state the research gap.",
          { selector: "p.fb-text" }
        )
      ).toBeInTheDocument();

      expect(
        screen.getByText("Version history")
      ).toBeInTheDocument();
    }, { timeout: 5000 });

    expect(
      server.feedback.map(
        (feedback) => feedback.status
      )
    ).toEqual([
      "Superseded",
      "Open",
    ]);

    const currentFeedback =
      server.feedback.find(
        (feedback) =>
          feedback.status === "Open"
      );

    expect(
      currentFeedback
    ).toBeDefined();

    expect(
      currentFeedback.version
    ).toBe(2);

    expect(
      currentFeedback.previousFeedbackId
    ).toBe(originalFeedbackId);

    expect(
      server.feedback[0].text
    ).toBe(
      "Group the studies by theme."
    );

    expect(
      currentFeedback.text
    ).toBe(
      "Group by theme and state the research gap."
    );

    /*
     * Existing tasks must remain linked to
     * the original feedback version.
     */

    expect(
      server.tasks.find(
        (task) =>
          task.id === originalTaskId
      )
    ).toMatchObject({
      feedbackId: originalFeedbackId,
      componentId: 900,
    });

    expect(
      await screen.findByText(
        /Linked to another version/i
      )
    ).toBeInTheDocument();

    /* ======================================
       RECORD REVISION HISTORY
    ====================================== */

    const revisionSummary =
      await screen.findByPlaceholderText(
        /What did you change in response/
      );

    await ui.type(
      revisionSummary,
      "Reorganized section 2.3 by theme"
    );

    await ui.click(
      screen.getByRole("button", {
        name: "Record change",
      })
    );

    expect(
      await screen.findByText(
        /Revision on "[^"]+": Reorganized section 2\.3 by theme/
      )
    ).toBeInTheDocument();

    expect(
      server.history.some(
        (history) =>
          history.type === "Revision" &&
          String(history.message).includes(
            "Reorganized section 2.3 by theme"
          )
      )
    ).toBe(true);
  });

  /* ========================================
     REVISION TASK COMPLETION
  ======================================== */

  it("completes section-linked revision tasks and resubmits academic work", async () => {
    const ui = userEvent.setup();

    await createProjectAndSelect(ui);

    const projectId = server.projects[0].id;

    const component = {
      id: 901,
      projectId,
      name: "Prototype",
      description: null,
      type: "Prototype",
      status: "Pending",
      dueDate: "2026-12-01",
      progress: 20,
      ownerId: null,
      archived: false,
    };

    server.components.push(component);

    const { projectApi } = await import("../services/projectApi");

    // Create the initial submission through the API.
    const initialSubmission = await projectApi.addSubmission(
      projectId,
      component.id,
      {
        reference: "https://example.com/prototype-v1",
        notes: "Initial prototype",
      }
    );

    expect(component.status).toBe("Submitted");

    // Record the external adviser decision.
    await projectApi.setComponentStatus(
      projectId,
      component.id,
      "For Revision",
      "Fix the login bug before resubmitting.",
      initialSubmission.id,
      "External Academic Adviser"
    );

    expect(component.status).toBe("For Revision");

    const getVersions = () =>
      server.submissions
        .filter(item =>
          String(item.componentId) === String(component.id)
        )
        .sort((a, b) => a.version - b.version);

    expect(getVersions()).toHaveLength(1);

    const original = getVersions()[0];

    expect(original.status).toBe("For Revision");

    server.tasks.push({
      id: 902,
      projectId,
      componentId: component.id,
      feedbackId: null,
      title: "Fix login bug",
      description: null,
      status: "To Do",
      assigneeId: null,
      dueDate: null,
      priority: "Medium",
      archived: false,
    });

    reopen("/dashboard/revisions/for-revision");

    const revisionCard = await screen.findByRole("article", {
      name: component.name,
    });

    expect(
      within(revisionCard).queryByRole("link", {
        name: "Resubmit work",
      })
    ).not.toBeInTheDocument();

    await ui.click(
      within(revisionCard).getByRole("link", {
        name: "View next actions",
      })
    );

    expect(window.location.pathname).toBe(
      "/dashboard/team/tasks"
    );

    expect(
      new URLSearchParams(window.location.search).get("componentId")
    ).toBe(String(component.id));

    const status = await screen.findByRole("combobox", {
      name: "Status for Fix login bug",
    });

    expect(status).toHaveValue("To Do");
    expect(status).toBeEnabled();

    await ui.selectOptions(status, "Done");

    await waitFor(() => {
      expect(
        server.tasks.find(task => task.id === 902).status
      ).toBe("Done");

      expect(
        screen.getByRole("combobox", {
          name: "Status for Fix login bug",
        })
      ).toHaveValue("Done");
    });

    reopen("/dashboard/revisions/for-revision");

    const readyCard = await screen.findByRole("article", {
      name: component.name,
    });

    await ui.click(
      within(readyCard).getByRole("link", {
        name: "Resubmit work",
      })
    );

    expect(window.location.pathname).toBe(
      "/dashboard/components/details"
    );

    expect(
      new URLSearchParams(window.location.search).get("id")
    ).toBe(String(component.id));

    const submissionPanel = await screen.findByRole(
      "button",
      {
        name: /^Submission & Review/i,
      }
    );

    if (
      submissionPanel.getAttribute("aria-expanded") !== "true"
    ) {
      await ui.click(submissionPanel);
    }

    expect(submissionPanel).toHaveAttribute(
      "aria-expanded",
      "true"
    );

    const submissionReference =
      await screen.findByLabelText(
        "Submission reference or document link"
      );

    expect(submissionReference).toBeVisible();

    await ui.type(
      submissionReference,
      "https://example.com/prototype-v2"
    );

    const submissionNotes =
      screen.getByLabelText("Submission notes");

    expect(submissionNotes).toBeVisible();

    await ui.type(
      submissionNotes,
      "Fixed the login bug."
    );

    expect(submissionReference).toHaveValue(
      "https://example.com/prototype-v2"
    );

    expect(submissionNotes).toHaveValue(
      "Fixed the login bug."
    );

    await ui.click(
      screen.getByRole("button", {
        name: "Resubmit Work",
      })
    );

    await waitFor(() => {
      expect(component.status).toBe("Resubmitted");
      expect(getVersions()).toHaveLength(2);
    });

    expect(original.status).toBe("For Revision");

    expect(original.reference).toBe(
      "https://example.com/prototype-v1"
    );

    expect(getVersions()[1]).toMatchObject({
      version: 2,
      status: "Resubmitted",
      reference: "https://example.com/prototype-v2",
      notes: "Fixed the login bug.",
    });

    reopen("/dashboard/revisions/resubmitted");

    expect(
      await screen.findByRole("link", {
        name: "Prototype",
      })
    ).toBeInTheDocument();

    reopen(`/dashboard/components/details?id=${component.id}`);

    const historyPanel = await screen.findByRole(
      "button",
      {
        name: /^Submission & Review/i,
      }
    );

    if (
      historyPanel.getAttribute("aria-expanded") !== "true"
    ) {
      await ui.click(historyPanel);
    }

    expect(
      await screen.findByText("Submission History")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Submission History")
    ).toBeVisible();

    expect(
      screen.getByText(/^Version 1$/)
    ).toBeInTheDocument();

    expect(
      screen.getByText(/^Version 2/)
    ).toBeInTheDocument();
  });

  /* ========================================
     SERVER ERROR HANDLING
  ======================================== */

  it("shows the server's message when a request is rejected", async () => {
    const ui = userEvent.setup();

    await createProjectAndSelect(ui);

    reopen("/dashboard/components/list");

    await ui.click(
      await screen.findByRole("button", {
        name: "+ Add component",
      })
    );

    await ui.type(
      screen.getByPlaceholderText(
        /Chapter 4/
      ),
      "Chapter 9"
    );

    fireEvent.change(
      screen.getByLabelText(/Due date/),
      {
        target: {
          value: "2026-12-01",
        },
      }
    );

    server.failNext = {
      status: 400,
      error:
        "The assignee must be an active member of this project.",
    };

    await ui.click(
      screen.getByRole("button", {
        name: "Add component",
      })
    );

    const banner =
      await screen.findByRole("alert");

    expect(
      within(banner).getByText(
        /assignee must be an active member/
      )
    ).toBeInTheDocument();

    expect(
      screen.getAllByRole("alert")
    ).toHaveLength(1);

    expect(
      server.components
    ).toHaveLength(0);

    /*
     * Failed requests must preserve
     * the user's unsaved form.
     */

    expect(
      screen.getByPlaceholderText(
        /Chapter 4/
      )
    ).toHaveValue("Chapter 9");

    expect(
      screen.getByLabelText(/Due date/)
    ).toHaveValue("2026-12-01");

    await ui.click(
      within(banner).getByRole(
        "button",
        {
          name: "Dismiss",
        }
      )
    );

    /*
     * A dismissed server error must not
     * reappear as a generic local error.
     */

    await waitFor(() => {
      expect(
        screen.queryByRole("alert")
      ).not.toBeInTheDocument();
    });

    expect(
      screen.getByPlaceholderText(
        /Chapter 4/
      )
    ).toHaveValue("Chapter 9");
  });

  /* ========================================
     NETWORK FAILURE
  ======================================== */

  it("tells the user when the server cannot be reached", async () => {
    const { api } = await import(
      "../services/apiClient"
    );

    api.defaults.adapter = () =>
      Promise.reject(
        Object.assign(
          new Error("Network Error"),
          {
            request: {},
          }
        )
      );

    open("/dashboard/overview");

    expect(
      await screen.findByText(
        /Cannot reach the AURA server/
      )
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Retry",
      })
    ).toBeInTheDocument();
  });

  /* ========================================
     PROJECT ARCHIVING
  ======================================== */

  it("deletes a project through the API", async () => {
    const ui = userEvent.setup();

    await createProjectAndSelect(
      ui,
      "Throwaway"
    );

    await ui.click(
      screen.getByRole("button", {
        name: /My Projects/,
      })
    );

    const card = (
      await screen.findByText(
        "Throwaway"
      )
    ).closest(".card");

    await ui.click(
      within(card).getByLabelText(
        "Project Options"
      )
    );

    await ui.click(
      within(card).getByText(
        "Delete Project"
      )
    );

    await waitFor(() => {
      expect(
        screen.queryByText("Throwaway")
      ).not.toBeInTheDocument();
    });

    expect(
      server.projects[0].archived
    ).toBe(true);
  });
});
