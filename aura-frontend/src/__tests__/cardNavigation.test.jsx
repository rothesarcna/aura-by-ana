import {
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import App from "../App";
import { installFakeServer } from "./fakeServer";

import {
  TEST_USER,
  TEST_PROJECT_ID,
} from "./testFixtures";

function openApp(path) {
  const server = installFakeServer({
    authenticated: true,
    seeded: true,
  });

  localStorage.setItem(
    `aura_remote_v1:${TEST_USER.id}`,
    JSON.stringify({
      selectedId: String(TEST_PROJECT_ID),
    })
  );

  window.history.pushState({}, "", path);

  render(<App />);

  return server;
}

function activeSections(server) {
  return server.components.filter(
    (component) =>
      String(component.projectId) === String(TEST_PROJECT_ID) &&
      !component.archived
  );
}

async function expectSectionNavigation(component) {
  await waitFor(() => {
    expect(window.location.pathname).toBe(
      "/dashboard/components/details"
    );

    expect(
      new URLSearchParams(window.location.search).get("id")
    ).toBe(String(component.id));
  });

  expect(
    await screen.findByRole("button", { name: "Workflow", exact: true })
  ).toBeVisible();
  const ui = userEvent.setup();
  await ui.click(screen.getByRole("button", { name: "Workflow", exact: true }));
  expect(await screen.findByText(/^Submission History \(/)).toBeVisible();
}

describe("project section card navigation", () => {
  it("opens the correct section when clicking the card body", async () => {
    const ui = userEvent.setup();

    const server = openApp(
      "/dashboard/components/list"
    );

    const component = activeSections(server)[0];

    expect(component).toBeDefined();

    const card = await screen.findByRole("article", {
      name: component.name,
    });

    await ui.click(
      within(card).getByRole("heading", {
        name: component.name,
      })
    );

    await expectSectionNavigation(component);
  });

  it("opens the correct section through the Details link", async () => {
    const ui = userEvent.setup();

    const server = openApp(
      "/dashboard/components/list"
    );

    const component = activeSections(server)[0];

    const card = await screen.findByRole("article", {
      name: component.name,
    });

    await ui.click(
      within(card).getByRole("link", {
        name: "View approved work",
      })
    );

    await expectSectionNavigation(component);
  });

  it("keeps Edit independent from card navigation", async () => {
    const ui = userEvent.setup();

    const server = openApp(
      "/dashboard/components/list"
    );

    const component = activeSections(server).find(
      (item) => item.status !== "Approved"
    );

    expect(component).toBeDefined();

    const card = await screen.findByRole("article", {
      name: component.name,
    });

    await ui.click(
      within(card).getByRole("button", {
        name: "Edit",
      })
    );

    expect(window.location.pathname).toBe(
      "/dashboard/components/list"
    );

    expect(
      await screen.findByDisplayValue(component.name)
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Save changes",
      })
    ).toBeInTheDocument();
  });
});

describe("submission card navigation", () => {
  it("opens the correct section when clicking the card body", async () => {
    const ui = userEvent.setup();

    const server = openApp(
      "/dashboard/revisions/pending"
    );

    const component = activeSections(server).find(
      (item) => item.status === "Pending"
    );

    expect(component).toBeDefined();

    const card = await screen.findByRole("article", {
      name: component.name,
    });

    const body = card.querySelector(
      ".submission-card-content"
    );

    expect(body).toBeInTheDocument();

    await ui.click(body);

    await expectSectionNavigation(component);
  });

  it("opens the correct section through its linked title", async () => {
    const ui = userEvent.setup();

    const server = openApp(
      "/dashboard/revisions/pending"
    );

    const component = activeSections(server)[0];

    const card = await screen.findByRole("article", {
      name: component.name,
    });

    await ui.click(
      within(card).getByRole("link", {
        name: component.name,
      })
    );

    await expectSectionNavigation(component);
  });

  it("opens a section-specific task list without triggering card navigation", async () => {
    const ui = userEvent.setup();

    const server = openApp(
      "/dashboard/revisions/for-revision"
    );

    const component = activeSections(server).find(
      (item) => item.status === "For Revision"
    );

    expect(component).toBeDefined();

    const card = await screen.findByRole("article", {
      name: component.name,
    });

    await ui.click(
      within(card).getByRole("link", {
        name: "View next actions",
      })
    );

    await waitFor(() => {
      expect(window.location.pathname).toBe(
        "/dashboard/team/tasks"
      );

      expect(
        new URLSearchParams(
          window.location.search
        ).get("componentId")
      ).toBe(String(component.id));
    });
  });
});

describe("simplified submission cards", () => {
  it("avoids repeating the full section progress display", async () => {
    const server = openApp(
      "/dashboard/revisions/pending"
    );

    const component = activeSections(server).find(
      (item) => item.status === "For Revision"
    );

    expect(component).toBeDefined();

    const card = await screen.findByRole("article", {
      name: component.name,
    });

    expect(
      within(card).queryByText("Section work progress")
    ).not.toBeInTheDocument();

    expect(
      within(card).queryByRole("link", {
        name: "Review feedback",
      })
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("link", {
        name: "View project sections",
        exact: true,
      })
    ).not.toBeInTheDocument();
  });

  it("preserves direct access to the section and its unfinished tasks", async () => {
    const server = openApp(
      "/dashboard/revisions/for-revision"
    );

    const component = activeSections(server).find(
      (item) =>
        item.status === "For Revision" &&
        server.tasks.some(
          (task) =>
            String(task.componentId) === String(item.id) &&
            !task.archived &&
            task.status !== "Done"
        )
    );

    expect(component).toBeDefined();

    const card = await screen.findByRole("article", {
      name: component.name,
    });

    expect(
      within(card).getByRole("link", {
        name: "Continue revisions",
      })
    ).toBeInTheDocument();

    expect(
      within(card).getByRole("link", {
        name: "View next actions",
      })
    ).toBeInTheDocument();

    expect(
      within(card).queryByRole("link", {
        name: "Resubmit work",
      })
    ).not.toBeInTheDocument();
  });
});

describe("submission search and status filters", () => {
  it("shows all active project sections by default", async () => {
    const server = openApp(
      "/dashboard/revisions/pending"
    );

    const components = activeSections(server);

    expect(components.length).toBeGreaterThan(0);

    for (const component of components) {
      expect(
        await screen.findByRole("article", {
          name: component.name,
        })
      ).toBeInTheDocument();
    }

    expect(
      screen.getByRole("combobox", {
        name: "Status",
      })
    ).toHaveValue("");
  });

  it("filters submissions by section name", async () => {
    const ui = userEvent.setup();

    const server = openApp(
      "/dashboard/revisions/pending"
    );

    const components = activeSections(server);
    const component = components[0];

    const search = await screen.findByRole("searchbox", {
      name: "Search project sections",
    });

    await ui.type(search, component.name);

    expect(
      screen.getByRole("article", {
        name: component.name,
      })
    ).toBeInTheDocument();

    for (const other of components) {
      if (
        other.id !== component.id &&
        !other.name.toLowerCase().includes(
          component.name.toLowerCase()
        ) &&
        !String(other.description || "").toLowerCase().includes(
          component.name.toLowerCase()
        )
      ) {
        expect(
          screen.queryByRole("article", {
            name: other.name,
          })
        ).not.toBeInTheDocument();
      }
    }
  });

  it("filters submissions by status", async () => {
    const ui = userEvent.setup();

    const server = openApp(
      "/dashboard/revisions/pending"
    );

    const components = activeSections(server);

    expect(
      components.some(
        (item) => item.status === "For Revision"
      )
    ).toBe(true);

    await ui.selectOptions(
      await screen.findByRole("combobox", {
        name: "Status",
      }),
      "For Revision"
    );

    for (const component of components) {
      const card = screen.queryByRole("article", {
        name: component.name,
      });

      if (component.status === "For Revision") {
        expect(card).toBeInTheDocument();
      } else {
        expect(card).not.toBeInTheDocument();
      }
    }
  });

  it("combines search and status filters", async () => {
    const ui = userEvent.setup();

    const server = openApp(
      "/dashboard/revisions/pending"
    );

    const component = activeSections(server).find(
      (item) => item.status === "For Revision"
    );

    expect(component).toBeDefined();

    await ui.type(
      await screen.findByRole("searchbox", {
        name: "Search project sections",
      }),
      component.name
    );

    const status = screen.getByRole("combobox", {
      name: "Status",
    });

    await ui.selectOptions(status, "Pending");

    expect(
      screen.queryByRole("article", {
        name: component.name,
      })
    ).not.toBeInTheDocument();

    await ui.selectOptions(status, "For Revision");

    expect(
      screen.getByRole("article", {
        name: component.name,
      })
    ).toBeInTheDocument();
  });

  it("clears filters and restores the complete section list", async () => {
    const ui = userEvent.setup();

    const server = openApp(
      "/dashboard/revisions/pending"
    );

    const search = await screen.findByRole("searchbox", {
      name: "Search project sections",
    });

    const status = screen.getByRole("combobox", {
      name: "Status",
    });

    await ui.type(
      search,
      "nonexistent-section-123456"
    );

    await ui.selectOptions(status, "For Revision");

    expect(
      document.querySelectorAll(
        ".submission-clickable-card"
      )
    ).toHaveLength(0);

    await ui.click(
      screen.getByRole("button", {
        name: "Clear filters",
      })
    );

    expect(search).toHaveValue("");
    expect(status).toHaveValue("");

    for (const component of activeSections(server)) {
      expect(
        await screen.findByRole("article", {
          name: component.name,
        })
      ).toBeInTheDocument();
    }
  });

  it("preserves the status filter when opening a direct revision route", async () => {
    const server = openApp(
      "/dashboard/revisions/for-revision"
    );

    const status = await screen.findByRole("combobox", {
      name: "Status",
    });

    expect(status).toHaveValue("For Revision");

    for (const component of activeSections(server)) {
      const card = screen.queryByRole("article", {
        name: component.name,
      });

      if (component.status === "For Revision") {
        expect(card).toBeInTheDocument();
      } else {
        expect(card).not.toBeInTheDocument();
      }
    }
  });
});
