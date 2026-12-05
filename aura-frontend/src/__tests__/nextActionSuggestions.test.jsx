
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import NextActionSuggestions from
  "../pages/feedback/NextActionSuggestions";

import { projectApi } from "../services/projectApi";

vi.mock("../services/projectApi", () => ({
  projectApi: {
    suggestNextActions: vi.fn(),
  },
}));

const PROJECT_ID = "101";
const SECTION_ID = "1001";
const FEEDBACK_ID = "701";

const feedback = {
  id: FEEDBACK_ID,
  projectId: PROJECT_ID,
  componentId: SECTION_ID,
  text: "Improve the research methodology.",
  status: "Open",
};

const createTask = (overrides = {}) => ({
  id: "501",
  projectId: PROJECT_ID,
  componentId: SECTION_ID,
  feedbackId: FEEDBACK_ID,
  title: "Revise abstract",
  status: "To Do",
  archived: false,
  ...overrides,
});

const suggestion = (
  title,
  description = "Update the document.",
  priority = "Medium"
) => ({
  title,
  description,
  priority,
});

const response = (suggestions, overrides = {}) => ({
  feedbackId: FEEDBACK_ID,
  componentId: SECTION_ID,
  suggestions,
  ...overrides,
});

function setup(overrides = {}) {
  const user = userEvent.setup();

  const actions = {
    addTask: vi.fn().mockResolvedValue(true),
    ...overrides.actions,
  };

  const permissions = {
    canCreateTask: true,
    isOwner: true,
    defaultAssignee: "",
    assignableMembers: [
      {
        id: "301",
        name: "Ana Reyes",
      },
    ],
    canAssignTaskTo: vi.fn(() => true),
    ...overrides.permissions,
  };

  const onBusyChange = vi.fn();

  render(
    <NextActionSuggestions
      projectId={PROJECT_ID}
      feedback={feedback}
      existingTasks={[]}
      {...overrides}
      permissions={permissions}
      actions={actions}
      onBusyChange={onBusyChange}
    />
  );

  return {
    user,
    actions,
    permissions,
    onBusyChange,
  };
}

async function generate(user, suggestions, overrides = {}) {
  projectApi.suggestNextActions.mockResolvedValue(
    response(suggestions, overrides)
  );

  await user.click(
    screen.getByRole("button", {
      name: /suggest next actions/i,
    })
  );
}

function titleInputs() {
  return screen.getAllByRole("textbox", {
    name: /task title/i,
  });
}

function createButton() {
  return screen.getByRole("button", {
    name: /^create \d+ tasks?$/i,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  projectApi.suggestNextActions.mockReset();
});

/* ==========================================
   GENERATION AND FILTERING
========================================== */

describe("AI next action generation", () => {
  it("generates suggestions for the correct feedback", async () => {
    const { user } = setup();

    await generate(user, [
      suggestion("Update methodology"),
    ]);

    expect(
      projectApi.suggestNextActions
    ).toHaveBeenCalledWith(
      PROJECT_ID,
      FEEDBACK_ID
    );

    expect(
      await screen.findByDisplayValue(
        "Update methodology"
      )
    ).toBeTruthy();
  });

  it("filters titles already present in the section", async () => {
    const { user } = setup({
      existingTasks: [createTask()],
    });

    await generate(user, [
      suggestion("Revise abstract"),
      suggestion("Update methodology"),
    ]);

    await screen.findByDisplayValue(
      "Update methodology"
    );

    expect(
      screen.queryByDisplayValue("Revise abstract")
    ).toBeNull();

    expect(titleInputs()).toHaveLength(1);
  });

  it("filters existing titles regardless of capitalization and whitespace", async () => {
    const { user } = setup({
      existingTasks: [createTask()],
    });

    await generate(user, [
      suggestion("  REVISE   ABSTRACT  "),
      suggestion("Update methodology"),
    ]);

    await screen.findByDisplayValue(
      "Update methodology"
    );

    expect(titleInputs()).toHaveLength(1);
  });

  it("filters duplicates within the generated batch", async () => {
    const { user } = setup();

    await generate(user, [
      suggestion("Update methodology"),
      suggestion("UPDATE METHODOLOGY"),
      suggestion(" Update   methodology "),
      suggestion("Improve references"),
    ]);

    await screen.findByDisplayValue(
      "Improve references"
    );

    expect(titleInputs()).toHaveLength(2);
  });

  it("allows titles belonging to archived tasks", async () => {
    const { user } = setup({
      existingTasks: [
        createTask({ archived: true }),
      ],
    });

    await generate(user, [
      suggestion("Revise abstract"),
    ]);

    expect(
      await screen.findByDisplayValue(
        "Revise abstract"
      )
    ).toBeTruthy();
  });

  it("allows matching titles from another section", async () => {
    const { user } = setup({
      existingTasks: [
        createTask({
          componentId: "1002",
        }),
      ],
    });

    await generate(user, [
      suggestion("Revise abstract"),
    ]);

    expect(
      await screen.findByDisplayValue(
        "Revise abstract"
      )
    ).toBeTruthy();
  });

  it("allows matching titles from another project", async () => {
    const { user } = setup({
      existingTasks: [
        createTask({
          projectId: "102",
        }),
      ],
    });

    await generate(user, [
      suggestion("Revise abstract"),
    ]);

    expect(
      await screen.findByDisplayValue(
        "Revise abstract"
      )
    ).toBeTruthy();
  });

  it("filters duplicates of completed tasks", async () => {
    const { user } = setup({
      existingTasks: [
        createTask({
          status: "Done",
        }),
      ],
    });

    await generate(user, [
      suggestion("Revise abstract"),
      suggestion("Improve references"),
    ]);

    await screen.findByDisplayValue(
      "Improve references"
    );

    expect(titleInputs()).toHaveLength(1);
  });

  it("filters empty and oversized titles", async () => {
    const { user } = setup();

    await generate(user, [
      suggestion(""),
      suggestion("   "),
      suggestion("A".repeat(201)),
      suggestion("Update methodology"),
    ]);

    await screen.findByDisplayValue(
      "Update methodology"
    );

    expect(titleInputs()).toHaveLength(1);
  });

  it("filters oversized descriptions", async () => {
    const { user } = setup();

    await generate(user, [
      suggestion(
        "Invalid description",
        "A".repeat(5001)
      ),
      suggestion("Update methodology"),
    ]);

    await screen.findByDisplayValue(
      "Update methodology"
    );

    expect(titleInputs()).toHaveLength(1);
  });

  it("limits valid suggestions to five", async () => {
    const { user } = setup();

    await generate(
      user,
      Array.from(
        { length: 8 },
        (_, index) =>
          suggestion(`Revision task ${index + 1}`)
      )
    );

    await screen.findByDisplayValue(
      "Revision task 5"
    );

    expect(titleInputs()).toHaveLength(5);

    expect(
      screen.queryByDisplayValue("Revision task 6")
    ).toBeNull();
  });

  it("shows a helpful message when no valid suggestions remain", async () => {
    const { user } = setup({
      existingTasks: [createTask()],
    });

    await generate(user, [
      suggestion("Revise abstract"),
      suggestion(" "),
    ]);

    expect(
      await screen.findByText(
        /no additional valid actions were suggested/i
      )
    ).toBeTruthy();

    expect(
      screen.queryByRole("textbox", {
        name: /task title/i,
      })
    ).toBeNull();
  });

  it("rejects a response belonging to another feedback", async () => {
    const { user } = setup();

    await generate(
      user,
      [suggestion("Update methodology")],
      { feedbackId: "999" }
    );

    expect(
      (await screen.findByRole("alert")).textContent
    ).toMatch(/invalid response/i);
  });

  it("rejects a response belonging to another section", async () => {
    const { user } = setup();

    await generate(
      user,
      [suggestion("Update methodology")],
      { componentId: "999" }
    );

    expect(
      (await screen.findByRole("alert")).textContent
    ).toMatch(/invalid response/i);
  });
});

/* ==========================================
   EDITING AND DUPLICATE PREVENTION
========================================== */

describe("AI next action draft validation", () => {
  it("rejects a suggestion edited to an existing task title", async () => {
    const { user, actions } = setup({
      existingTasks: [createTask()],
    });

    await generate(user, [
      suggestion("Update methodology"),
    ]);

    const input =
      await screen.findByDisplayValue(
        "Update methodology"
      );

    fireEvent.change(input, {
      target: {
        value: "REVISE   ABSTRACT",
      },
    });

    await user.click(createButton());

    expect(
      (await screen.findByRole("alert")).textContent
    ).toMatch(/already exists in this section/i);

    expect(actions.addTask).not.toHaveBeenCalled();
  });

  it("rejects duplicate titles among selected suggestions", async () => {
    const { user, actions } = setup();

    await generate(user, [
      suggestion("Update methodology"),
      suggestion("Improve references"),
    ]);

    const input =
      await screen.findByDisplayValue(
        "Improve references"
      );

    fireEvent.change(input, {
      target: {
        value: "UPDATE   METHODOLOGY",
      },
    });

    await user.click(createButton());

    expect(
      (await screen.findByRole("alert")).textContent
    ).toMatch(/already exists in this section/i);

    expect(actions.addTask).not.toHaveBeenCalled();
  });

  it("allows saving after deselecting a conflicting suggestion", async () => {
    const { user, actions } = setup();

    await generate(user, [
      suggestion("Update methodology"),
      suggestion("Improve references"),
    ]);

    const input =
      await screen.findByDisplayValue(
        "Improve references"
      );

    fireEvent.change(input, {
      target: {
        value: "Update methodology",
      },
    });

    await user.click(
      screen.getByRole("checkbox", {
        name: "Suggestion 2",
      })
    );

    await user.click(createButton());

    await waitFor(() => {
      expect(actions.addTask).toHaveBeenCalledTimes(1);
    });

    expect(actions.addTask).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Update methodology",
      })
    );
  });

  it("rejects an empty edited title", async () => {
    const { user, actions } = setup();

    await generate(user, [
      suggestion("Update methodology"),
    ]);

    const input =
      await screen.findByDisplayValue(
        "Update methodology"
      );

    fireEvent.change(input, {
      target: {
        value: " ",
      },
    });

    await user.click(createButton());

    expect(
      (await screen.findByRole("alert")).textContent
    ).toMatch(/enter a task title/i);

    expect(actions.addTask).not.toHaveBeenCalled();
  });

  it("disables creation when all suggestions are deselected", async () => {
    const { user, actions } = setup();

    await generate(user, [
      suggestion("Update methodology"),
    ]);

    await screen.findByDisplayValue(
      "Update methodology"
    );

    await user.click(
      screen.getByRole("checkbox", {
        name: "Suggestion 1",
      })
    );

    expect(createButton().disabled).toBe(true);

    expect(actions.addTask).not.toHaveBeenCalled();
  });
});

/* ==========================================
   SAVING AND RELATIONSHIPS
========================================== */

describe("AI next action saving", () => {
  it("creates a task linked to the correct section and feedback", async () => {
    const { user, actions } = setup();

    await generate(user, [
      suggestion(
        "Update methodology",
        "Explain the sampling method.",
        "High"
      ),
    ]);

    await screen.findByDisplayValue(
      "Update methodology"
    );

    await user.click(createButton());

    await waitFor(() => {
      expect(actions.addTask).toHaveBeenCalledWith({
        title: "Update methodology",
        description: "Explain the sampling method.",
        componentId: SECTION_ID,
        feedbackId: FEEDBACK_ID,
        assignee: "",
        due: "",
        priority: "High",
        status: "To Do",
      });
    });
  });

  it("preserves edited assignment, priority and due date", async () => {
    const { user, actions } = setup();

    await generate(user, [
      suggestion("Update methodology"),
    ]);

    await screen.findByDisplayValue(
      "Update methodology"
    );

    await user.selectOptions(
      screen.getByLabelText(/assign to/i),
      "301"
    );

    await user.selectOptions(
      screen.getByLabelText(/priority/i),
      "High"
    );

    fireEvent.change(
      screen.getByLabelText(/due date/i),
      {
        target: {
          value: "2026-12-07",
        },
      }
    );

    await user.click(createButton());

    await waitFor(() => {
      expect(actions.addTask).toHaveBeenCalledWith(
        expect.objectContaining({
          assignee: "301",
          priority: "High",
          due: "2026-12-07",
        })
      );
    });
  });

  it("removes successfully saved suggestions", async () => {
    const { user } = setup();

    await generate(user, [
      suggestion("Update methodology"),
    ]);

    await screen.findByDisplayValue(
      "Update methodology"
    );

    await user.click(createButton());

    await waitFor(() => {
      expect(
        screen.queryByDisplayValue(
          "Update methodology"
        )
      ).toBeNull();
    });

    expect(
      await screen.findByText(
        /1 next action\(s\) created/i
      )
    ).toBeTruthy();
  });

  it("retains unsuccessful suggestions for retry", async () => {
    const { user } = setup({
      actions: {
        addTask: vi.fn().mockResolvedValue(null),
      },
    });

    await generate(user, [
      suggestion("Update methodology"),
    ]);

    await screen.findByDisplayValue(
      "Update methodology"
    );

    await user.click(createButton());

    expect(
      (await screen.findByRole("alert")).textContent
    ).toMatch(/could not create/i);

    expect(
      screen.getByDisplayValue(
        "Update methodology"
      )
    ).toBeTruthy();
  });

  it("retains successful tasks when a later save fails", async () => {
    const addTask = vi.fn()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(null);

    const { user } = setup({
      actions: { addTask },
    });

    await generate(user, [
      suggestion("Update methodology"),
      suggestion("Improve references"),
    ]);

    await screen.findByDisplayValue(
      "Improve references"
    );

    await user.click(createButton());

    expect(
      (await screen.findByRole("alert")).textContent
    ).toMatch(/previously saved actions were retained/i);

    expect(
      screen.queryByDisplayValue(
        "Update methodology"
      )
    ).toBeNull();

    expect(
      screen.getByDisplayValue(
        "Improve references"
      )
    ).toBeTruthy();

    expect(addTask).toHaveBeenCalledTimes(2);
  });

  it("rejects invalid assignment before saving any tasks", async () => {
    const { user, actions } = setup({
      permissions: {
        canAssignTaskTo: vi.fn(() => false),
      },
    });

    await generate(user, [
      suggestion("Update methodology"),
    ]);

    await screen.findByDisplayValue(
      "Update methodology"
    );

    await user.click(createButton());

    expect(
      (await screen.findByRole("alert")).textContent
    ).toMatch(/invalid assignment/i);

    expect(actions.addTask).not.toHaveBeenCalled();
  });
});

/* ==========================================
   PERMISSIONS AND ERROR HANDLING
========================================== */

describe("AI next action access and errors", () => {
  it("hides suggestions from users without task creation permission", () => {
    setup({
      permissions: {
        canCreateTask: false,
      },
    });

    expect(
      screen.queryByRole("button", {
        name: /suggest next actions/i,
      })
    ).toBeNull();

    expect(
      projectApi.suggestNextActions
    ).not.toHaveBeenCalled();
  });

  it("disables generation when the workflow is disabled", () => {
    setup({
      disabled: true,
    });

    expect(
      screen.getByRole("button", {
        name: /suggest next actions/i,
      }).disabled
    ).toBe(true);
  });

  it("restricts ordinary members to their default assignment", async () => {
    const { user, actions } = setup({
      permissions: {
        isOwner: false,
        defaultAssignee: "301",
      },
    });

    await generate(user, [
      suggestion("Update methodology"),
    ]);

    await screen.findByDisplayValue(
      "Update methodology"
    );

    expect(
      screen.getByLabelText(/assign to/i).disabled
    ).toBe(true);

    await user.click(createButton());

    await waitFor(() => {
      expect(actions.addTask).toHaveBeenCalledWith(
        expect.objectContaining({
          assignee: "301",
        })
      );
    });
  });

  it("displays an error when AI generation fails", async () => {
    const { user, actions } = setup();

    projectApi.suggestNextActions.mockRejectedValue(
      new Error("AI service unavailable.")
    );

    await user.click(
      screen.getByRole("button", {
        name: /suggest next actions/i,
      })
    );

    expect(
      await screen.findByRole("alert")
    ).toBeTruthy();

    expect(actions.addTask).not.toHaveBeenCalled();

    expect(
      screen.getByRole("button", {
        name: /suggest next actions/i,
      }).disabled
    ).toBe(false);
  });

  it("notifies the parent when generation starts and finishes", async () => {
    const { user, onBusyChange } = setup();

    await generate(user, [
      suggestion("Update methodology"),
    ]);

    await screen.findByDisplayValue(
      "Update methodology"
    );

    expect(onBusyChange).toHaveBeenNthCalledWith(
      1,
      true
    );

    expect(onBusyChange).toHaveBeenLastCalledWith(
      false
    );
  });

  it("cancels unsaved suggestions without creating tasks", async () => {
    const { user, actions } = setup();

    await generate(user, [
      suggestion("Update methodology"),
    ]);

    await screen.findByDisplayValue(
      "Update methodology"
    );

    await user.click(
      screen.getByRole("button", {
        name: /^cancel$/i,
      })
    );

    expect(
      screen.queryByDisplayValue(
        "Update methodology"
      )
    ).toBeNull();

    expect(actions.addTask).not.toHaveBeenCalled();

    expect(
      screen.getByRole("button", {
        name: /suggest next actions/i,
      })
    ).toBeTruthy();
  });
});
