
import {
  cleanup,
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
} from "vitest";

import App from "../App";

import { installFakeServer } from "./fakeServer";

import {
  TEST_USER,
  TEST_PROJECT_ID,
} from "./testFixtures";

/* =====================================================
   SECTION INTEGRATION TEST HELPERS
   ===================================================== */

function prepareServer() {
  return installFakeServer({
    authenticated: true,
    seeded: true,
  });
}

function openProject(
  projectId,
  path
) {
  cleanup();

  localStorage.setItem(
    `aura_remote_v1:${TEST_USER.id}`,
    JSON.stringify({
      selectedId: String(projectId),
    })
  );

  window.history.pushState(
    {},
    "",
    path
  );

  return render(<App />);
}

function activeSections(
  server,
  projectId = TEST_PROJECT_ID
) {
  return server.components.filter(
    (component) =>
      String(component.projectId) ===
        String(projectId) &&
      !component.archived
  );
}

function eligibleSection(server) {
  const section = activeSections(server).find(
    (component) =>
      component.status !== "Approved"
  );

  expect(section).toBeDefined();

  return section;
}

function sectionPath(path, sectionId) {
  const separator = path.includes("?")
    ? "&"
    : "?";

  return (
    `${path}${separator}` +
    `componentId=${sectionId}`
  );
}

function currentSectionId() {
  return new URLSearchParams(
    window.location.search
  ).get("componentId");
}

async function expectSectionContext(section) {
  await screen.findByText(
    "Showing records associated with this section."
  );

  const bar = document.querySelector(
    ".section-context-bar"
  );

  expect(bar).toBeInTheDocument();

  expect(
    within(bar).getByText(section.name)
  ).toBeInTheDocument();

  expect(currentSectionId()).toBe(
    String(section.id)
  );

  return bar;
}

/* =====================================================
   SECTION CONTEXT AND NAVIGATION
   ===================================================== */

describe("section context integration", () => {
  it("displays the selected section context", async () => {
    const server = prepareServer();

    const section = eligibleSection(server);

    openProject(
      TEST_PROJECT_ID,
      sectionPath(
        "/dashboard/feedback/all",
        section.id
      )
    );

    await expectSectionContext(section);
  });

  it("provides a direct return to the section workspace", async () => {
    const server = prepareServer();

    const section = eligibleSection(server);

    openProject(
      TEST_PROJECT_ID,
      sectionPath(
        "/dashboard/feedback/all",
        section.id
      )
    );

    const bar =
      await expectSectionContext(section);

    expect(
      within(bar).getByRole("link", {
        name: /Back to section/i,
      })
    ).toHaveAttribute(
      "href",
      `/dashboard/components/details?id=${section.id}`
    );
  });

  it("clears section context through normal navigation", async () => {
    const ui = userEvent.setup();

    const server = prepareServer();

    const section = eligibleSection(server);

    openProject(
      TEST_PROJECT_ID,
      sectionPath(
        "/dashboard/feedback/all",
        section.id
      )
    );

    const bar =
      await expectSectionContext(section);

    await ui.click(
      within(bar).getByRole("link", {
        name: "Clear section filter",
      })
    );

    await waitFor(() => {
      expect(currentSectionId()).toBeNull();

      expect(
        document.querySelector(
          ".section-context-bar"
        )
      ).not.toBeInTheDocument();
    });
  });

  it("rejects an invalid section identifier", async () => {
    prepareServer();

    openProject(
      TEST_PROJECT_ID,
      "/dashboard/feedback/add?componentId=999999"
    );

    expect(
      await screen.findByText(
        "Section unavailable"
      )
    ).toBeInTheDocument();

    expect(
      screen.queryByPlaceholderText(
        /What needs to change/
      )
    ).not.toBeInTheDocument();
  });

  it("rejects an archived section", async () => {
    const server = prepareServer();

    const section = eligibleSection(server);

    section.archived = true;

    openProject(
      TEST_PROJECT_ID,
      sectionPath(
        "/dashboard/feedback/add",
        section.id
      )
    );

    expect(
      await screen.findByText(
        "Section unavailable"
      )
    ).toBeInTheDocument();

    expect(
      screen.queryByPlaceholderText(
        /What needs to change/
      )
    ).not.toBeInTheDocument();
  });

  it("rejects a section belonging to another project", async () => {
    const server = prepareServer();

    const foreignSection =
      server.components.find(
        (component) =>
          String(component.projectId) !==
            String(TEST_PROJECT_ID) &&
          !component.archived
      );

    expect(foreignSection).toBeDefined();

    openProject(
      TEST_PROJECT_ID,
      sectionPath(
        "/dashboard/feedback/all",
        foreignSection.id
      )
    );

    expect(
      await screen.findByText(
        "Section unavailable"
      )
    ).toBeInTheDocument();
  });
});

/* =====================================================
   FEEDBACK CREATION AND SECTION ASSOCIATION
   ===================================================== */

describe("section-scoped feedback integration", () => {
  it("preselects and locks the contextual feedback section", async () => {
    const server = prepareServer();

    const section = eligibleSection(server);

    openProject(
      TEST_PROJECT_ID,
      sectionPath(
        "/dashboard/feedback/add",
        section.id
      )
    );

    const selector =
      await screen.findByLabelText(
        /Project section/
      );

    expect(selector).toHaveValue(
      String(section.id)
    );

    expect(selector).toBeDisabled();
  });

  it("allows section selection in the global feedback form", async () => {
    prepareServer();

    openProject(
      TEST_PROJECT_ID,
      "/dashboard/feedback/add"
    );

    const selector =
      await screen.findByLabelText(
        /Project section/
      );

    expect(selector).toBeEnabled();

    expect(currentSectionId()).toBeNull();
  });

  it("preserves section context when cancelling feedback creation", async () => {
    const ui = userEvent.setup();

    const server = prepareServer();

    const section = eligibleSection(server);

    openProject(
      TEST_PROJECT_ID,
      sectionPath(
        "/dashboard/feedback/add",
        section.id
      )
    );

    await ui.click(
      await screen.findByRole("link", {
        name: "Cancel",
      })
    );

    await waitFor(() => {
      expect(window.location.pathname).toBe(
        "/dashboard/feedback/all"
      );

      expect(currentSectionId()).toBe(
        String(section.id)
      );
    });
  });

  it("creates feedback under the selected section and preserves context", async () => {
    const ui = userEvent.setup();

    const server = prepareServer();

    const section = eligibleSection(server);

    const message =
      "Section integration feedback test.";

    openProject(
      TEST_PROJECT_ID,
      sectionPath(
        "/dashboard/feedback/add",
        section.id
      )
    );

    await ui.type(
      await screen.findByPlaceholderText(
        /What needs to change/
      ),
      message
    );

    await ui.click(
      screen.getByRole("button", {
        name: "Save",
        exact: true,
      })
    );

    await waitFor(() => {
      const feedback = server.feedback.find(
        (item) =>
          item.text === message
      );

      expect(feedback).toBeDefined();

      expect(
        String(feedback.componentId)
      ).toBe(String(section.id));

      expect(
        String(feedback.projectId)
      ).toBe(String(TEST_PROJECT_ID));
    });

    await waitFor(() => {
      expect(window.location.pathname).toBe(
        "/dashboard/feedback/details"
      );

      expect(currentSectionId()).toBe(
        String(section.id)
      );
    });

    await expectSectionContext(section);
  });

  it("does not display feedback from a different selected section", async () => {
    const server = prepareServer();

    const feedback = server.feedback.find(
      (item) =>
        item.projectId === TEST_PROJECT_ID &&
        item.componentId &&
        item.status !== "Superseded"
    );

    expect(feedback).toBeDefined();

    const otherSection =
      activeSections(server).find(
        (component) =>
          String(component.id) !==
          String(feedback.componentId)
      );

    expect(otherSection).toBeDefined();

    openProject(
      TEST_PROJECT_ID,
      sectionPath(
        `/dashboard/feedback/details?id=${feedback.id}`,
        otherSection.id
      )
    );

    await expectSectionContext(otherSection);

    await waitFor(() => {
      expect(
        screen.queryByText(
          feedback.text,
          {
            selector: "p.fb-text",
          }
        )
      ).not.toBeInTheDocument();
    });
  });
});

/* =====================================================
   RESOURCE CREATION AND SECTION ASSOCIATION
   ===================================================== */

describe("section-scoped resource integration", () => {
  it("locks the resource section selector", async () => {
    const server = prepareServer();

    const section = eligibleSection(server);

    openProject(
      TEST_PROJECT_ID,
      sectionPath(
        "/dashboard/files/links",
        section.id
      )
    );

    const selector =
      await screen.findByLabelText(
        /Connect to component/
      );

    expect(selector).toHaveValue(
      String(section.id)
    );

    expect(selector).toBeDisabled();
  });

  it("allows section selection in global resources", async () => {
    prepareServer();

    openProject(
      TEST_PROJECT_ID,
      "/dashboard/files/links"
    );

    const selector =
      await screen.findByLabelText(
        /Connect to component/
      );

    expect(selector).toBeEnabled();
  });

  it("saves a shared link under the selected section", async () => {
    const ui = userEvent.setup();

    const server = prepareServer();

    const section = eligibleSection(server);

    const title =
      "Section Integration Document";

    openProject(
      TEST_PROJECT_ID,
      sectionPath(
        "/dashboard/files/links",
        section.id
      )
    );

    await ui.type(
      await screen.findByLabelText("Title"),
      title
    );

    await ui.type(
      screen.getByLabelText("URL"),
      "https://example.com/section-document"
    );

    await ui.click(
      screen.getByRole("button", {
        name: "Add",
        exact: true,
      })
    );

    await waitFor(() => {
      const resource = server.files.find(
        (item) => item.name === title
      );

      expect(resource).toBeDefined();

      expect(
        String(resource.componentId)
      ).toBe(String(section.id));

      expect(
        String(resource.projectId)
      ).toBe(String(TEST_PROJECT_ID));
    });

    expect(
      await screen.findByText(title)
    ).toBeInTheDocument();

    await expectSectionContext(section);
  });

  it("blocks resource creation for an invalid section", async () => {
    prepareServer();

    openProject(
      TEST_PROJECT_ID,
      "/dashboard/files/links?componentId=999999"
    );

    expect(
      await screen.findByText(
        "Section unavailable"
      )
    ).toBeInTheDocument();

    expect(
      screen.queryByLabelText("URL")
    ).not.toBeInTheDocument();
  });
});

/* =====================================================
   PROJECT CONTEXT ISOLATION
   ===================================================== */

describe("project switching integration", () => {
  it("does not reuse section context after changing projects", async () => {
    const server = prepareServer();

    const section = eligibleSection(server);

    const secondProject =
      server.projects.find(
        (project) =>
          String(project.id) !==
            String(TEST_PROJECT_ID) &&
          !project.archived
      );

    expect(secondProject).toBeDefined();

    const path = sectionPath(
      "/dashboard/feedback/all",
      section.id
    );

    openProject(
      TEST_PROJECT_ID,
      path
    );

    await expectSectionContext(section);

    openProject(
      secondProject.id,
      path
    );

    expect(
      await screen.findByText(
        "Section unavailable"
      )
    ).toBeInTheDocument();

    const bar = document.querySelector(
      ".section-context-bar"
    );

    expect(
      within(bar).queryByText(section.name)
    ).not.toBeInTheDocument();
  });

  it("loads the correct section after changing projects", async () => {
    const server = prepareServer();

    const firstSection =
      eligibleSection(server);

    const secondSection =
      server.components.find(
        (component) =>
          String(component.projectId) !==
            String(TEST_PROJECT_ID) &&
          !component.archived
      );

    expect(secondSection).toBeDefined();

    openProject(
      TEST_PROJECT_ID,
      sectionPath(
        "/dashboard/feedback/all",
        firstSection.id
      )
    );

    await expectSectionContext(firstSection);

    openProject(
      secondSection.projectId,
      sectionPath(
        "/dashboard/feedback/all",
        secondSection.id
      )
    );

    await expectSectionContext(secondSection);
  });
});
