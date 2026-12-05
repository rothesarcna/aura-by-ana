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
  describe,
  expect,
  it,
  vi,
} from "vitest";

import App from "../App";

import {
  MAIN_NAV,
  PROJECT_NAV,
} from "../config/navigation";

import { installFakeServer } from "./fakeServer";

import {
  TEST_USER,
  TEST_PASSWORD,
  TEST_PROJECT_ID,
} from "./testFixtures";

import {
  loginStudent,
  logout,
} from "../services/authService";

/* =====================================================
   TEST HELPERS
   ===================================================== */

function renderRoute(path) {
  window.history.pushState({}, "", path);

  return render(<App />);
}

function openApp(
  path,
  {
    project = TEST_PROJECT_ID,
    authenticated = true,
    seeded = true,
  } = {}
) {
  const server = installFakeServer({
    authenticated,
    seeded,
  });

  if (project && authenticated) {
    localStorage.setItem(
      `aura_remote_v1:${TEST_USER.id}`,
      JSON.stringify({
        selectedId: String(project),
      })
    );
  }

  const view = renderRoute(path);

  return {
    ...view,
    server,
  };
}

function reopen(path) {
  cleanup();

  return renderRoute(path);
}

async function waitForContent() {
  await waitFor(() => {
    const content =
      document.querySelector(".content");

    expect(content).toBeInTheDocument();

    expect(
      content.textContent.trim().length
    ).toBeGreaterThan(10);

    expect(content.textContent).not.toMatch(
      /Open a project first/
    );
  });
}

async function loginThroughUI(
  ui,
  identifier = TEST_USER.email,
  password = TEST_PASSWORD
) {
  await ui.type(
    await screen.findByPlaceholderText(
      "Enter your email or student ID"
    ),
    identifier
  );

  await ui.type(
    screen.getByPlaceholderText(
      "Enter your password"
    ),
    password
  );

  await ui.click(
    screen.getByRole("button", {
      name: "Log In",
    })
  );
}

async function createProject(
  ui,
  title = "Empty Project"
) {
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
    "IT 1 - A"
  );

  await ui.click(
    screen.getByRole("button", {
      name: "Create Project",
    })
  );

  return screen.findByText(title);
}

const allRoutes = (nav) =>
  nav
    .flatMap((group) => group.sections)
    .flatMap((section) =>
      section.views?.length
        ? section.views.map(
            (view) =>
              `/dashboard/${section.id}/${view.id}`
          )
        : [
            section.path ||
              `/dashboard/${section.id}`,
          ]
    );

/* =====================================================
   ROUTE COVERAGE
   ===================================================== */

describe("every route renders", () => {
  const routes = [
    ...new Set([
      ...allRoutes(PROJECT_NAV),
      ...allRoutes(MAIN_NAV),
    ]),
  ];

  it.each(routes)(
    "seeded project: %s",
    async (route) => {
      openApp(route);

      await waitForContent();
    }
  );

  it.each(routes)(
    "brand-new empty project: %s",
    async (route) => {
      const ui = userEvent.setup();

      const { server } = openApp(
        "/dashboard/overview",
        {
          project: null,
          seeded: false,
        }
      );

      const projectCard =
        await createProject(ui);

      await ui.click(projectCard);

      await screen.findByRole("button", {
        name: /My Projects/,
      });

      expect(server.projects).toHaveLength(1);

      expect(server.projects[0].title).toBe(
        "Empty Project"
      );

      expect(server.components).toHaveLength(0);

      reopen(route);

      await waitForContent();
    }
  );
});

/* =====================================================
   SERVER-BASED AUTHENTICATION
   ===================================================== */

describe("server-backed authentication", () => {
  it("logs in with a registered account", async () => {
    const ui = userEvent.setup();

    const { server } = openApp("/login", {
      authenticated: false,
      project: null,
    });

    await loginThroughUI(ui);

    expect(
      await screen.findByText("My Projects")
    ).toBeInTheDocument();

    expect(
      await screen.findByText(
        "Campus Shuttle Tracker"
      )
    ).toBeInTheDocument();

    expect(server.authenticated).toBe(true);

    expect(
      server.requests.some(
        (request) =>
          request.url === "/auth/login" &&
          request.method === "post"
      )
    ).toBe(true);
  });

  it("rejects a wrong password", async () => {
    const ui = userEvent.setup();

    const { server } = openApp("/login", {
      authenticated: false,
      project: null,
    });

    await loginThroughUI(
      ui,
      TEST_USER.email,
      "wrongpass"
    );

    expect(
      await screen.findByText(/Invalid email/)
    ).toBeInTheDocument();

    expect(server.authenticated).toBe(false);
  });

  it("redirects to login when not signed in", async () => {
    openApp("/dashboard/overview", {
      authenticated: false,
      project: null,
    });

    expect(
      await screen.findByText("Welcome back")
    ).toBeInTheDocument();
  });

  it("restores an authenticated server session", async () => {
    const { server } = openApp(
      "/dashboard/overview",
      {
        project: null,
      }
    );

    expect(
      await screen.findByText("My Projects")
    ).toBeInTheDocument();

    expect(
      server.requests.some(
        (request) =>
          request.url === "/auth/me"
      )
    ).toBe(true);
  });

  it("does not trust a forged localStorage session", async () => {
    installFakeServer({
      authenticated: false,
      seeded: false,
    });

    localStorage.setItem(
      "aura_session",
      JSON.stringify(TEST_USER)
    );

    renderRoute("/dashboard/overview");

    expect(
      await screen.findByText("Welcome back")
    ).toBeInTheDocument();
  });

  it("does not send a spoofable user identity header", async () => {
    const { server } = openApp(
      "/dashboard/overview",
      {
        project: null,
      }
    );

    await screen.findByText("My Projects");

    expect(
      server.requests.length
    ).toBeGreaterThan(0);

    expect(
      server.requests.every(
        (request) =>
          !Object.keys(request.headers).some(
            (header) =>
              header.toLowerCase() ===
              "x-user-id"
          )
      )
    ).toBe(true);
  });
});

/* =====================================================
   PROJECT COMPONENTS
   ===================================================== */

describe("project components", () => {
  it("adds a component and edits it", async () => {
    const ui = userEvent.setup();

    const { server } = openApp(
      "/dashboard/components/list"
    );

    await ui.click(
      await screen.findByRole("button", {
        name: "+ Add section",
      })
    );

    await ui.type(
      screen.getByPlaceholderText(/Chapter 4/),
      "Chapter 4: Results"
    );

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
        name: "Add section",
      })
    );

    const component =
      await screen.findByText(
        "Chapter 4: Results"
      );

    const row = screen.getByRole("article", {
      name: "Chapter 4: Results",
    });

    expect(row).toContainElement(component);

    await ui.click(
      within(row).getByRole("button", {
        name: "Edit",
      })
    );

    const name = screen.getByDisplayValue(
      "Chapter 4: Results"
    );

    await ui.clear(name);

    await ui.type(
      name,
      "Chapter 4: Findings"
    );

    await ui.click(
      screen.getByRole("button", {
        name: "Save changes",
      })
    );

    expect(
      await screen.findByText(
        "Chapter 4: Findings"
      )
    ).toBeInTheDocument();

    expect(
      server.components.some(
        (component) =>
          component.name ===
          "Chapter 4: Findings"
      )
    ).toBe(true);
  });

  it("validates the component form", async () => {
    const ui = userEvent.setup();

    const { server } = openApp(
      "/dashboard/components/list"
    );

    const initialCount =
      server.components.length;

    await ui.click(
      await screen.findByRole("button", {
        name: "+ Add section",
      })
    );

    await ui.click(
      screen.getByRole("button", {
        name: "Add section",
      })
    );

    expect(
      await screen.findByText(
        "Section name is required."
      )
    ).toBeInTheDocument();

    expect(server.components).toHaveLength(
      initialCount
    );
  });

  it("requires a deadline for every component", async () => {
    const ui = userEvent.setup();

    const { server } = openApp(
      "/dashboard/components/list"
    );

    const initialCount =
      server.components.length;

    await ui.click(
      await screen.findByRole("button", {
        name: "+ Add section",
      })
    );

    await ui.type(
      screen.getByPlaceholderText(/Chapter 4/),
      "No deadline yet"
    );

    await ui.click(
      screen.getByRole("button", {
        name: "Add section",
      })
    );

    expect(
      await screen.findByText(
        "Due date is required."
      )
    ).toBeInTheDocument();

    expect(server.components).toHaveLength(
      initialCount
    );
  });

  it("persists components across a reload", async () => {
    const ui = userEvent.setup();

    const { server } = openApp(
      "/dashboard/components/list"
    );

    await ui.click(
      await screen.findByRole("button", {
        name: "+ Add section",
      })
    );

    await ui.type(
      screen.getByPlaceholderText(/Chapter 4/),
      "Persisted Component"
    );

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
        name: "Add section",
      })
    );

    await screen.findByText(
      "Persisted Component"
    );

    expect(
      server.components.some(
        (component) =>
          component.name ===
          "Persisted Component"
      )
    ).toBe(true);

    reopen("/dashboard/components/list");

    expect(
      await screen.findByText(
        "Persisted Component"
      )
    ).toBeInTheDocument();
  });

  it("rejects approval while section tasks are unfinished", async () => {
    const ui = userEvent.setup();

    const { server } = openApp(
      "/dashboard/components/approval"
    );

    const component = server.components.find(
      item =>
        item.projectId === TEST_PROJECT_ID &&
        item.name === "Chapter 2: Review of Related Literature"
    );

    expect(component).toBeDefined();

    const tasks = server.tasks.filter(
      task =>
        String(task.projectId) === String(TEST_PROJECT_ID) &&
        String(task.componentId) === String(component.id) &&
        !task.archived
    );

    expect(tasks.some(task => task.status !== "Done")).toBe(true);

    // Arrange a formally submitted section with unfinished tasks.
    component.status = "Submitted";

    const submission = server.submissions
      .filter(item =>
        String(item.componentId) === String(component.id)
      )
      .sort((a, b) => b.version - a.version)[0];

    expect(submission).toBeDefined();
    submission.status = "Submitted";

    reopen(`/dashboard/components/details?id=${component.id}`);

    const decision = await screen.findByLabelText("Review decision");

    expect(
      within(decision).queryByRole("option", {
        name: "Approved",
      })
    ).not.toBeInTheDocument();

    expect(
      await screen.findByText(
        /Approval becomes available after all unfinished tasks are completed/i
      )
    ).toBeInTheDocument();

    const { projectApi } = await import("../services/projectApi");

    await expect(
      projectApi.setComponentStatus(
        TEST_PROJECT_ID,
        component.id,
        "Approved",
        "Test approval",
        submission.id,
        "External Academic Adviser"
      )
    ).rejects.toThrow();

    expect(component.status).toBe("Submitted");
    expect(submission.status).toBe("Submitted");
  });

  it("records the adviser decision after all tasks are complete", async () => {
    const ui = userEvent.setup();

    const { server } = openApp(
      "/dashboard/components/approval"
    );

    const component = server.components.find(
      item =>
        item.projectId === TEST_PROJECT_ID &&
        item.name === "Chapter 2: Review of Related Literature"
    );

    expect(component).toBeDefined();
    expect(component.status).toBe("For Revision");

    const tasks = server.tasks.filter(
      task =>
        String(task.projectId) === String(TEST_PROJECT_ID) &&
        String(task.componentId) === String(component.id) &&
        !task.archived
    );

    expect(tasks.length).toBeGreaterThan(0);

    tasks.forEach(task => {
      task.status = "Done";
      task.completedAt = new Date().toISOString();
    });

    // Preserve the legacy stored progress regression check.
    component.progress = 17;

    const getVersions = () =>
      server.submissions
        .filter(item =>
          String(item.componentId) === String(component.id)
        )
        .sort((a, b) => a.version - b.version);

    const previousCount = getVersions().length;
    const previousVersion = getVersions().at(-1);

    expect(previousVersion.status).toBe("For Revision");

    // Seed a formal review association for the existing revision task.
    const linkedFeedback = server.feedback.find(item =>
      String(item.componentId) === String(component.id) &&
      item.type === "Feedback" && item.status !== "Superseded" &&
      server.tasks.some(task => !task.archived &&
        String(task.componentId) === String(component.id) &&
        String(task.feedbackId) === String(item.id))
    );
    expect(linkedFeedback).toBeDefined();
    linkedFeedback.sourceSubmissionId = previousVersion.id;


    reopen(`/dashboard/components/details?id=${component.id}`);

    await ui.click(await screen.findByRole("button", { name: "Workflow" }));
    await ui.click(await screen.findByRole("button", { name: "Resubmit revised work" }));
    await ui.type(
      await screen.findByLabelText("Document link"),
      "https://example.com/revised-chapter"
    );

    await ui.type(
      screen.getByLabelText("Submission notes"),
      "Completed all required revisions."
    );

    await ui.click(
      screen.getByRole("button", {
        name: "Resubmit Work",
      })
    );

    await waitFor(() => {
      expect(component.status).toBe("Resubmitted");
      expect(getVersions()).toHaveLength(previousCount + 1);
    });

    expect(previousVersion.status).toBe("For Revision");

    const latest = getVersions().at(-1);

    expect(latest.version).toBe(previousVersion.version + 1);
    expect(latest.reference).toBe(
      "https://example.com/revised-chapter"
    );

    await ui.selectOptions(
      await screen.findByLabelText("Review decision"),
      "Approved"
    );

    await ui.type(
      screen.getByLabelText("Review notes"),
      "External adviser confirmed all revisions."
    );

    await ui.click(
      screen.getByRole("button", {
        name: "Save review decision",
      })
    );

    await waitFor(() => {
      expect(component.status).toBe("Approved");
      expect(latest.status).toBe("Approved");
    });

    expect(latest.reviewSource).toBe("EXTERNAL_ADVISER");
    expect(latest.reviewNotes).toBe(
      "External adviser confirmed all revisions."
    );

    expect(latest.reviewedAt).toBeTruthy();
    expect(component.progress).toBe(17);

    const { projectApi } = await import("../services/projectApi");

    const result = await projectApi.setComponentStatus(
      TEST_PROJECT_ID,
      component.id,
      "Approved",
      "External adviser confirmed all revisions.",
      latest.id,
      latest.reviewerName || "External Academic Adviser"
    );

    expect(result.progress).toBe(100);

    reopen(`/dashboard/components/details?id=${component.id}`);

    expect(
      await screen.findByText(/^Submission History \(/)
    ).toBeInTheDocument();

    expect(
      screen.queryByLabelText("Review decision")
    ).not.toBeInTheDocument();
  });
});
/* =====================================================
   FEEDBACK AND NEXT ACTIONS
   ===================================================== */

describe("feedback and next actions", () => {
  it("records feedback and creates a linked next action", async () => {
    const ui = userEvent.setup();

    const { server } = openApp(
      "/dashboard/feedback/add"
    );

    const component = server.components.find(
      (entry) =>
        entry.projectId === TEST_PROJECT_ID &&
        !entry.archived &&
        entry.status !== "Approved"
    );

    expect(component).toBeDefined();

    const sectionSelect =
      await screen.findByLabelText(/Project section/);

    await ui.selectOptions(
      sectionSelect,
      String(component.id)
    );

    expect(sectionSelect).toHaveValue(
      String(component.id)
    );

    const feedbackInput =
      await screen.findByPlaceholderText(
        /What needs to change/
      );

    await ui.type(
      feedbackInput,
      "Objectives are too broad."
    );

    await ui.click(
      screen.getByRole("button", {
        name: "Save",
      })
    );

    await userEvent.setup().click(await screen.findByRole("button", { name: "Create manually" }));

    const actionInput =
      await screen.findByPlaceholderText(
        /Rewrite the research objectives/
      );

    await waitFor(() => {
      expect(
        screen.getByText(
          "Objectives are too broad.",
          { selector: "p.fb-text" }
        )
      ).toBeInTheDocument();
    });

    const feedback = server.feedback.find(
      (entry) =>
        entry.projectId === TEST_PROJECT_ID &&
        entry.text === "Objectives are too broad."
    );

    expect(feedback).toBeDefined();

    expect(feedback.componentId).toBe(
      component.id
    );

    expect(
      server.tasks.filter(
        (entry) =>
          entry.feedbackId === feedback.id &&
          !entry.archived
      )
    ).toHaveLength(0);

    await ui.type(
      actionInput,
      "Rewrite objectives"
    );

    await ui.click(
      screen.getByRole("button", {
        name: "Add manual action",
      })
    );

    await waitFor(() => {
      expect(
        screen.getByText(
          "Rewrite objectives",
          { selector: "strong" }
        )
      ).toBeInTheDocument();
    });

    const task = server.tasks.find(
      (entry) =>
        entry.projectId === TEST_PROJECT_ID &&
        entry.title === "Rewrite objectives" &&
        entry.feedbackId === feedback.id
    );

    expect(task).toBeDefined();

    expect(task.componentId).toBe(
      feedback.componentId
    );

    expect(task.status).toBe("To Do");
  });
});

/* =====================================================
   REVISIONS
   ===================================================== */

describe("revision workflow", () => {
  it("blocks resubmission until every revision task is complete", async () => {
    const ui = userEvent.setup();

    const { server } = openApp(
      "/dashboard/revisions/for-revision"
    );

    const component = server.components.find(
      item =>
        item.projectId === TEST_PROJECT_ID &&
        item.status === "For Revision"
    );

    expect(component).toBeDefined();

    const getVersions = () =>
      server.submissions
        .filter(item =>
          String(item.componentId) === String(component.id)
        )
        .sort((a, b) => a.version - b.version);

    const previousCount = getVersions().length;
    const previousVersion = getVersions().at(-1);

    expect(previousVersion).toBeDefined();
    expect(previousVersion.status).toBe("For Revision");

    // Seed a formal review association for the existing revision task.
    const linkedFeedback = server.feedback.find(item =>
      String(item.componentId) === String(component.id) &&
      item.type === "Feedback" && item.status !== "Superseded" &&
      server.tasks.some(task => !task.archived &&
        String(task.componentId) === String(component.id) &&
        String(task.feedbackId) === String(item.id))
    );
    expect(linkedFeedback).toBeDefined();
    linkedFeedback.sourceSubmissionId = previousVersion.id;


    const incompleteTasks = server.tasks.filter(
      task =>
        task.projectId === TEST_PROJECT_ID &&
        task.componentId === component.id &&
        task.status !== "Done" &&
        !task.archived
    );

    expect(incompleteTasks.length).toBeGreaterThan(0);

    const blockedCard = await screen.findByRole("article", { name: component.name });
    expect(within(blockedCard).getByRole("link", { name: "View next actions" })).toBeVisible();

    expect(
      screen.queryByRole("link", {
        name: "Prepare resubmission",
      })
    ).not.toBeInTheDocument();

    // Verify that the formal submission page also blocks resubmission.
    reopen(`/dashboard/components/details?id=${component.id}`);

    expect(
      await screen.findByText(
        /Complete all remaining revision tasks before resubmitting/i
      )
    ).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "Resubmit revised work" })).toBeDisabled();

    expect(
      screen.queryByLabelText(
        "Document link"
      )
    ).not.toBeInTheDocument();

    const { projectApi } = await import("../services/projectApi");

    await expect(
      projectApi.addSubmission(
        TEST_PROJECT_ID,
        component.id,
        {
          reference: "https://example.com/premature",
          notes: "Premature resubmission",
        }
      )
    ).rejects.toThrow();

    expect(component.status).toBe("For Revision");
    expect(getVersions()).toHaveLength(previousCount);

    reopen("/dashboard/revisions/for-revision");

    const revisionCard = await screen.findByRole("article", {
      name: component.name,
    });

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

    for (const task of incompleteTasks) {
      const status = await screen.findByRole("combobox", {
        name: `Status for ${task.title}`,
      });

      expect(status).toBeEnabled();
      expect(status).not.toHaveValue("Done");

      await ui.selectOptions(status, "Done");

      await waitFor(() => {
        expect(
          server.tasks.find(
            item => item.id === task.id
          ).status
        ).toBe("Done");

        expect(
          screen.getByRole("combobox", {
            name: `Status for ${task.title}`,
          })
        ).toHaveValue("Done");
      });
    }

    reopen("/dashboard/revisions/for-revision");

    const readyCard = await screen.findByRole("article", {
      name: component.name,
    });

    await ui.click(
      within(readyCard).getByRole("link", {
        name: "Prepare resubmission",
      })
    );

    expect(window.location.pathname).toBe(
      "/dashboard/components/details"
    );

    expect(
      new URLSearchParams(window.location.search).get("id")
    ).toBe(String(component.id));

    await ui.click(await screen.findByRole("button", { name: "Workflow" }));
    await ui.click(await screen.findByRole("button", { name: "Resubmit revised work" }));
    await ui.type(
      await screen.findByLabelText("Document link"),
      "https://example.com/completed-revision"
    );

    await ui.type(
      screen.getByLabelText("Submission notes"),
      "All revision tasks have been completed."
    );

    await ui.click(
      screen.getByRole("button", {
        name: "Resubmit Work",
      })
    );

    await waitFor(() => {
      expect(component.status).toBe("Resubmitted");
      expect(getVersions()).toHaveLength(previousCount + 1);
    });

    expect(previousVersion.status).toBe("For Revision");

    expect(getVersions().at(-1)).toMatchObject({
      version: previousVersion.version + 1,
      status: "Resubmitted",
      reference: "https://example.com/completed-revision",
    });
  });

  it("renders component-linked revision tasks", async () => {
    const { server } = openApp(
      "/dashboard/revisions/pending"
    );

    const component = server.components.find(
      (component) =>
        component.projectId ===
          TEST_PROJECT_ID &&
        component.status === "Pending"
    );

    const tasks = server.tasks.filter(
      (task) =>
        task.projectId === TEST_PROJECT_ID &&
        task.componentId === component.id
    );

    expect(tasks.length).toBeGreaterThan(0);

    const ui = userEvent.setup();

    const card = await screen.findByRole("article", {
      name: component.name,
    });

    await ui.click(
      within(card).getByRole("link", {
        name: component.name,
      })
    );

    expect(window.location.pathname).toBe(
      "/dashboard/components/details"
    );

    expect(
      new URLSearchParams(window.location.search).get("id")
    ).toBe(String(component.id));

    await ui.click(await screen.findByRole("button", { name: "Tasks" }));

    await screen.findByRole("link", {
      name: "Manage next actions",
    });

    const taskSection = document.getElementById("section-tasks");

    expect(taskSection).toBeInTheDocument();

    for (const task of tasks.filter(item => !item.archived)) {
      expect(
        within(taskSection).getByText(task.title, {
          selector: "strong",
        })
      ).toBeInTheDocument();
    }

    const unrelatedTasks = server.tasks.filter(
      task =>
        task.projectId === TEST_PROJECT_ID &&
        task.componentId !== component.id &&
        !task.archived &&
        !tasks.some(item => item.title === task.title)
    );

    for (const task of unrelatedTasks) {
      expect(
        within(taskSection).queryByText(task.title, {
          selector: "strong",
        })
      ).not.toBeInTheDocument();
    }
  });
});

/* =====================================================
   TEAM MEMBERS
   ===================================================== */

describe("team management", () => {
  it("adds a team member to the project", async () => {
    const ui = userEvent.setup();

    const { server } = openApp(
      "/dashboard/team/members"
    );

    const account = server.accounts.find(
      (entry) =>
        entry.fullName === "Zed Ocampo"
    );

    expect(account).toBeDefined();

    const emailInput =
      await screen.findByLabelText(
        /^Email$/i
      );

    await ui.type(
      emailInput,
      account.email
    );

    await ui.click(
      screen.getByRole("button", {
        name: "Add",
        exact: true,
      })
    );

    await waitFor(() => {
      expect(
        screen.getByText("Zed Ocampo")
      ).toBeInTheDocument();
    });

    const member = server.members.find(
      (entry) =>
        entry.projectId === TEST_PROJECT_ID &&
        String(entry.userId) === String(account.id) &&
        entry.active
    );

    expect(member).toBeDefined();

    expect(member.name).toBe("Zed Ocampo");

    expect(member.email).toBe(account.email);
  });
});

/* =====================================================
   FILES AND LINKS
   ===================================================== */

describe("files and links", () => {
  it("adds a shared link", async () => {
    const ui = userEvent.setup();

    openApp("/dashboard/files/links");

    await ui.type(
      await screen.findByLabelText("Title"),
      "Shared Doc"
    );

    await ui.type(
      screen.getByLabelText("URL"),
      "https://docs.google.com/abc"
    );

    await ui.click(
      screen.getByRole("button", {
        name: "Add",
      })
    );

    expect(
      await screen.findByText("Shared Doc")
    ).toBeInTheDocument();
  });
});

/* =====================================================
   PROJECT MANAGEMENT
   ===================================================== */

describe("project management", () => {
  it("creates and deletes a project", async () => {
    const ui = userEvent.setup();

    const { server } = openApp(
      "/dashboard/overview",
      {
        project: null,
      }
    );

    const title = "Brand New Thesis";

    const projectName =
      await createProject(ui, title);

    expect(projectName).toBeInTheDocument();

    const project = server.projects.find(
      (project) => project.title === title
    );

    expect(project).toBeDefined();

    const card = projectName.closest(".card");

    await ui.click(
      within(card).getByLabelText(
        "Project Options"
      )
    );

    await ui.click(
      within(card).getByText(
        "Archive Project"
      )
    );

    await waitFor(() => {
      expect(
        screen.queryByText(title)
      ).not.toBeInTheDocument();

      expect(project.archived).toBe(true);
    });
  });

  it("saves project settings and updates the header", async () => {
    const ui = userEvent.setup();

    const { server } = openApp(
      "/dashboard/project-settings"
    );

    const title =
      await screen.findByLabelText(
        "Project title"
      );

    await ui.clear(title);

    await ui.type(
      title,
      "Renamed Thesis"
    );

    await ui.click(
      screen.getByRole("button", {
        name: "Save changes",
      })
    );

    expect(
      await screen.findByText(
        "Changes saved."
      )
    ).toBeInTheDocument();

    expect(
      screen.getAllByText(
        "Renamed Thesis"
      ).length
    ).toBeGreaterThan(0);

    expect(
      server.projects.find(
        (project) =>
          project.id === TEST_PROJECT_ID
      ).title
    ).toBe("Renamed Thesis");
  });

  it("requires a project title", async () => {
    const ui = userEvent.setup();

    openApp("/dashboard/project-settings");

    await ui.clear(
      await screen.findByLabelText(
        "Project title"
      )
    );

    await ui.click(
      screen.getByRole("button", {
        name: "Save changes",
      })
    );

    expect(
      await screen.findByText(
        "Project title is required."
      )
    ).toBeInTheDocument();
  });

  it("deleting a project returns to My Projects", async () => {
    const ui = userEvent.setup();

    vi.spyOn(
      window,
      "confirm"
    ).mockReturnValue(true);

    const { server } = openApp(
      "/dashboard/project-settings"
    );

    await ui.click(
      await screen.findByRole("button", {
        name: "Delete project",
      })
    );

    expect(
      await screen.findByText("My Projects")
    ).toBeInTheDocument();

    expect(
      screen.queryByText(
        "Campus Shuttle Tracker"
      )
    ).not.toBeInTheDocument();

    expect(
      server.projects.find(
        (project) =>
          project.id === TEST_PROJECT_ID
      ).archived
    ).toBe(true);
  });

  it("empty search offers a way out", async () => {
    const ui = userEvent.setup();

    openApp("/dashboard/overview", {
      project: null,
    });

    await ui.type(
      await screen.findByLabelText(
        "Search projects"
      ),
      "zzzz-nothing"
    );

    expect(
      await screen.findByText(
        /No projects match/
      )
    ).toBeInTheDocument();

    await ui.click(
      screen.getByRole("button", {
        name: "Clear filters",
      })
    );

    expect(
      await screen.findByText(
        "Campus Shuttle Tracker"
      )
    ).toBeInTheDocument();
  });
});

/* =====================================================
   SETTINGS
   ===================================================== */

describe("application settings", () => {
  it("changes the application theme", async () => {
    const ui = userEvent.setup();

    openApp("/dashboard/settings/display");

    await ui.selectOptions(
      await screen.findByRole("combobox"),
      "dark"
    );

    await waitFor(() => {
      expect(
        document.querySelector(".dash")
      ).toHaveAttribute(
        "data-theme",
        "dark"
      );
    });
  });
});

/* =====================================================
   ACCOUNT MANAGEMENT
   ===================================================== */

describe("account management", () => {
  it("changes the password and authenticates with the new password", async () => {
    const ui = userEvent.setup();

    const { server } = openApp(
      "/dashboard/account/profile",
      {
        project: null,
      }
    );

    const button =
      await screen.findByText(
        "Change password",
        {
          selector: "button",
        }
      );

    const form = button.closest("form");

    const inputs =
      form.querySelectorAll("input");

    await ui.type(
      inputs[0],
      TEST_PASSWORD
    );

    await ui.type(
      inputs[1],
      "newpass99"
    );

    await ui.type(
      inputs[2],
      "newpass99"
    );

    await ui.click(
      within(form).getByRole("button", {
        name: "Change password",
      })
    );

    expect(
      await screen.findByText(
        "Password changed successfully."
      )
    ).toBeInTheDocument();

    expect(
      server.accounts.find(
        (account) =>
          account.id === TEST_USER.id
      ).password
    ).toBe("newpass99");

    cleanup();

    await logout();

    expect(server.authenticated).toBe(false);

    await expect(
      loginStudent(
        TEST_USER.email,
        TEST_PASSWORD
      )
    ).rejects.toThrow(/Invalid email/);

    const authenticatedUser =
      await loginStudent(
        TEST_USER.email,
        "newpass99"
      );

    expect(authenticatedUser.id).toBe(
      TEST_USER.id
    );

    expect(server.authenticated).toBe(true);

    expect(
      authenticatedUser
    ).not.toHaveProperty("password");
  });

  it("registers an account and logs in using the Student ID", async () => {
    const ui = userEvent.setup();

    const { server } = openApp(
      "/register",
      {
        authenticated: false,
        seeded: false,
        project: null,
      }
    );

    await screen.findByRole("button", {
      name: /register|create/i,
    });

    const fill = async (id, value) => {
      await ui.type(
        document.getElementById(id),
        value
      );
    };

    await fill(
      "fullName",
      "Test Student"
    );

    await fill(
      "studentId",
      "2024-1111"
    );

    await fill(
      "email",
      "test@school.edu.ph"
    );

    await fill("course", "BSIT");

    await fill(
      "password",
      "password1"
    );

    await fill(
      "confirmPassword",
      "password1"
    );

    await ui.click(
      screen.getByRole("button", {
        name: /register|create/i,
      })
    );

    expect(
      await screen.findByText(
        /Account created/
      )
    ).toBeInTheDocument();

    const account = server.accounts.find(
      (account) =>
        account.email ===
        "test@school.edu.ph"
    );

    expect(account).toBeDefined();

    expect(account.role).toBe("student");

    await loginThroughUI(
      ui,
      "2024-1111",
      "password1"
    );

    expect(
      await screen.findByText("My Projects")
    ).toBeInTheDocument();

    expect(server.authenticated).toBe(true);

    expect(
      server.requests.some(
        (request) =>
          request.url === "/auth/register"
      )
    ).toBe(true);
  });
});

/* =====================================================
   HEADER AND SIDEBAR
   ===================================================== */

describe("layout: header and sidebar", () => {
  it("home shows global navigation, brand and create button", async () => {
    openApp("/dashboard/overview", {
      project: null,
    });

    await screen.findByText("My Projects");

    expect(
      screen.getByText(
        "Global Navigation"
      )
    ).toBeInTheDocument();

    for (const name of [
      /Home.*My Projects/,
      "Settings",
      "Account",
      "Help & Guide",
    ]) {
      expect(
        screen.getByRole("link", {
          name,
        })
      ).toBeInTheDocument();
    }

    expect(
      screen.getByRole("img", {
        name: "AURA Logo",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Create New Project",
      })
    ).toBeInTheDocument();
  });

  it("an open project shows sidebar groups and header details", async () => {
    openApp("/dashboard/overview");

    await screen.findByRole("button", {
      name: /My Projects/,
    });

    const sidebar = screen.getByRole("complementary", {
      name: "Navigation",
    });

    const headings = Array.from(
      sidebar.querySelectorAll(".nav-group")
    ).map((element) => element.textContent.trim());

    expect(headings).toEqual(["Workspace"]);

    const expectedLinks = [
      ["Dashboard", "/dashboard/overview"],
      ["Project Sections", "/dashboard/components/list"],
      ["Next Actions", "/dashboard/team/tasks"],
      ["Team Members", "/dashboard/team/members"],
      ["Project Settings", "/dashboard/project-settings"],
    ];

    for (const [name, path] of expectedLinks) {
      const link = within(sidebar).getByRole("link", {
        name: new RegExp(`^${name}(?:\\s*\\d+)?$`, "i"),
      });

      expect(link).toBeInTheDocument();

      if (path) {
        expect(link).toHaveAttribute("href", path);
      }
    }

    for (const obsoleteLabel of [
      "Feedback",
      "Submissions",
      "Resources",
      "Activity & History",
      "Feedback Journal",
      "Clarification Tracker",
      "Revision History",
      "Files & Links",
      "Submission Reviews",
      "Revision Tasks",
    ]) {
      expect(
        within(sidebar).queryByRole("link", {
          name: obsoleteLabel,
          exact: true,
        })
      ).not.toBeInTheDocument();
    }

    expect(
      screen.getByText(/Deadline:/)
    ).toBeInTheDocument();

    expect(
      screen.getByText(/Progress: \d+%/)
    ).toBeInTheDocument();
  });


  it("every sidebar link points to a page that renders", async () => {
    const {
      PROJECT_SIDEBAR,
      GLOBAL_SIDEBAR,
    } = await import(
      "../config/navigation"
    );

    const links = [
      ...PROJECT_SIDEBAR,
      ...GLOBAL_SIDEBAR,
    ].flatMap((group) =>
      group.items.map(
        (item) => item.to
      )
    );

    for (const to of new Set(links)) {
      cleanup();

      openApp(to);

      await waitForContent();
    }
  });

  it("the account menu provides account, help and logout", async () => {
    const ui = userEvent.setup();

    const { server } = openApp(
      "/dashboard/overview"
    );

    await ui.click(
      await screen.findByRole("button", {
        name: "Account menu",
      })
    );

    expect(
      screen.getByRole("menuitem", {
        name: /Account/,
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("menuitem", {
        name: /Help/,
      })
    ).toBeInTheDocument();

    await ui.click(
      screen.getByRole("menuitem", {
        name: /Log out/,
      })
    );

    expect(
      await screen.findByText("Welcome back")
    ).toBeInTheDocument();

    expect(server.authenticated).toBe(false);

    expect(
      server.requests.some(
        (request) =>
          request.url === "/auth/logout"
      )
    ).toBe(true);
  });
});
