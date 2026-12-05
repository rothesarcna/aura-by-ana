
import React from "react";

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import RevisionTaskForm from "../components/common/RevisionTaskForm";

const mocks = vi.hoisted(() => ({
  addTask: vi.fn(),
  clearError: vi.fn(),
  data: {},
}));

vi.mock("../context/ProjectContext", () => ({
  useProject: () => ({
    data: mocks.data,
    actions: {
      addTask: mocks.addTask,
    },
    clearError: mocks.clearError,
  }),
}));

const section = {
  id: "section-1",
  projectId: "project-1",
  name: "Literature Review",
  status: "For Revision",
  archived: false,
};

const otherSection = {
  id: "section-2",
  projectId: "project-1",
  name: "Methodology",
  status: "Pending",
  archived: false,
};

const feedback = {
  id: "feedback-1",
  projectId: "project-1",
  componentId: "section-1",
  type: "feedback",
  text: "Explain the research gap.",
  status: "Open",
  version: 1,
  archived: false,
};

const otherFeedback = {
  ...feedback,
  id: "feedback-2",
  componentId: "section-2",
  text: "Improve the research methodology.",
};

const members = [
  {
    id: "member-1",
    name: "Project Leader",
    registered: true,
  },
  {
    id: "member-2",
    name: "Researcher",
    registered: true,
  },
];

function createPermissions(overrides = {}) {
  return {
    isOwner: true,
    canCreateTask: true,
    defaultAssignee: "",
    assignableMembers: members,
    canAssignTaskTo: (id) =>
      !id || members.some(
        (member) => member.id === id
      ),
    ...overrides,
  };
}

function renderForm({
  permissions = {},
  fixedComponentId = "section-1",
  fixedFeedbackId = "",
  route = "/dashboard/components/details?id=section-1",
  onSuccess = vi.fn(),
  onCancel = vi.fn(),
} = {}) {
  const view = render(
    <MemoryRouter initialEntries={[route]}>
      <RevisionTaskForm
        permissions={createPermissions(permissions)}
        fixedComponentId={fixedComponentId}
        fixedFeedbackId={fixedFeedbackId}
        onSuccess={onSuccess}
        onCancel={onCancel}
      />
    </MemoryRouter>
  );

  return {
    ...view,
    onSuccess,
    onCancel,
  };
}

function taskInput() {
  return screen.getByPlaceholderText(
    "e.g. Revise the methodology"
  );
}

function addButton() {
  return screen.getByRole("button", {
    name: "Add task",
  });
}

describe("Shared revision task form", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    mocks.addTask.mockResolvedValue(true);

    mocks.data = {
      project: {
        id: "project-1",
      },
      components: [
        { ...section },
        { ...otherSection },
      ],
      feedback: [
        { ...feedback },
        { ...otherFeedback },
      ],
      feedbackHistory: [
        { ...feedback },
        { ...otherFeedback },
      ],
    };
  });

  afterEach(() => {
    cleanup();
  });

  it("preselects and locks the current section", () => {
    renderForm();

    const select = screen.getByLabelText(
      "Project section"
    );

    expect(select).toHaveValue("section-1");
    expect(select).toBeDisabled();
  });

  it("preselects and locks the related feedback", () => {
    renderForm({
      fixedFeedbackId: "feedback-1",
    });

    const select = screen.getByLabelText(
      "Related feedback"
    );

    expect(select).toHaveValue("feedback-1");
    expect(select).toBeDisabled();

    expect(
      within(select).queryByRole("option", {
        name: "General task",
      })
    ).not.toBeInTheDocument();
  });

  it("shows only feedback belonging to the selected section", () => {
    renderForm();

    const select = screen.getByLabelText(
      "Related feedback (optional)"
    );

    expect(
      within(select).getByRole("option", {
        name: "Explain the research gap.",
      })
    ).toBeInTheDocument();

    expect(
      within(select).queryByRole("option", {
        name: "Improve the research methodology.",
      })
    ).not.toBeInTheDocument();
  });

  it("creates a task linked to the correct section and feedback", async () => {
    const ui = userEvent.setup();

    const { onSuccess } = renderForm({
      fixedFeedbackId: "feedback-1",
    });

    await ui.type(
      taskInput(),
      "Explain the research gap"
    );

    await ui.selectOptions(
      screen.getByLabelText("Assign to"),
      "member-2"
    );

    await ui.selectOptions(
      screen.getByLabelText("Priority"),
      "High"
    );

    await ui.click(addButton());

    await waitFor(() => {
      expect(mocks.addTask).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Explain the research gap",
          componentId: "section-1",
          feedbackId: "feedback-1",
          assignee: "member-2",
          priority: "High",
        })
      );

      expect(onSuccess).toHaveBeenCalledTimes(1);
    });

    expect(mocks.addTask).toHaveBeenCalledTimes(1);
  });

  it("allows a general task without feedback", async () => {
    const ui = userEvent.setup();

    renderForm();

    await ui.type(
      taskInput(),
      "Collect recent studies"
    );

    await ui.click(addButton());

    await waitFor(() => {
      expect(mocks.addTask).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Collect recent studies",
          componentId: "section-1",
          feedbackId: "",
        })
      );
    });
  });

  it("assigns ordinary members to themselves", async () => {
    const ui = userEvent.setup();

    renderForm({
      permissions: {
        isOwner: false,
        defaultAssignee: "member-2",
        assignableMembers: [members[1]],
        canAssignTaskTo: (id) =>
          id === "member-2",
      },
    });

    const assignee = screen.getByLabelText(
      "Assign to"
    );

    expect(assignee).toHaveValue("member-2");
    expect(assignee).toBeDisabled();

    await ui.type(
      taskInput(),
      "Review related literature"
    );

    await ui.click(addButton());

    await waitFor(() => {
      expect(mocks.addTask).toHaveBeenCalledWith(
        expect.objectContaining({
          assignee: "member-2",
        })
      );
    });
  });

  it("hides the form when task creation is unauthorized", () => {
    renderForm({
      permissions: {
        canCreateTask: false,
      },
    });

    expect(
      screen.queryByRole("button", {
        name: "Add task",
      })
    ).not.toBeInTheDocument();

    expect(mocks.addTask).not.toHaveBeenCalled();
  });

  it("blocks new tasks in approved sections", () => {
    mocks.data.components[0].status = "Approved";

    renderForm();

    expect(
      screen.getByText(
        "Tasks cannot be added to this section in its current status."
      )
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("button", {
        name: "Add task",
      })
    ).not.toBeInTheDocument();
  });

  it("blocks new tasks in archived sections", () => {
    mocks.data.components[0].archived = true;

    renderForm();

    expect(
      screen.queryByRole("button", {
        name: "Add task",
      })
    ).not.toBeInTheDocument();

    expect(mocks.addTask).not.toHaveBeenCalled();
  });

  it("blocks tasks linked to resolved feedback", () => {
    mocks.data.feedback[0].status = "Resolved";
    mocks.data.feedbackHistory[0].status = "Resolved";

    renderForm({
      fixedFeedbackId: "feedback-1",
    });

    expect(
      screen.getByText(
        /selected feedback is no longer available/i
      )
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("button", {
        name: "Add task",
      })
    ).not.toBeInTheDocument();
  });

  it("blocks feedback belonging to another section", () => {
    renderForm({
      fixedFeedbackId: "feedback-2",
    });

    expect(
      screen.getByText(
        /selected feedback is no longer available/i
      )
    ).toBeInTheDocument();

    expect(mocks.addTask).not.toHaveBeenCalled();
  });

  it("blocks an invalid section URL", () => {
    renderForm({
      fixedComponentId: "",
      route: "/dashboard/team/tasks?componentId=missing",
    });

    expect(
      screen.getByText(
        "The selected project section is unavailable."
      )
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("button", {
        name: "Add task",
      })
    ).not.toBeInTheDocument();
  });

  it("allows cancellation without creating a task", async () => {
    const ui = userEvent.setup();

    const { onCancel } = renderForm();

    await ui.click(
      screen.getByRole("button", {
        name: "Cancel",
      })
    );

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(mocks.addTask).not.toHaveBeenCalled();
  });

  it("keeps cancellation available in the empty state", async () => {
    const ui = userEvent.setup();

    mocks.data.components[0].status = "Approved";

    const { onCancel } = renderForm();

    await ui.click(
      screen.getByRole("button", {
        name: "Cancel",
      })
    );

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(mocks.addTask).not.toHaveBeenCalled();
  });

  it("rejects a whitespace-only task title", async () => {
    const ui = userEvent.setup();

    renderForm();

    await ui.type(taskInput(), "   ");
    await ui.click(addButton());

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Enter a task title.");

    expect(mocks.addTask).not.toHaveBeenCalled();
  });

  it("rejects an ineligible assignee", async () => {
    const ui = userEvent.setup();

    renderForm({
      permissions: {
        canAssignTaskTo: () => false,
      },
    });

    await ui.type(
      taskInput(),
      "Review research objectives"
    );

    await ui.click(addButton());

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent(
      "Choose an eligible registered member."
    );

    expect(mocks.addTask).not.toHaveBeenCalled();
  });

  it("preserves the draft when creation fails", async () => {
    const ui = userEvent.setup();

    mocks.addTask.mockResolvedValue(null);

    const { onSuccess } = renderForm();

    await ui.type(
      taskInput(),
      "Update references"
    );

    await ui.click(addButton());

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent(
      /operation could not be completed/i
    );

    expect(taskInput()).toHaveValue(
      "Update references"
    );

    expect(onSuccess).not.toHaveBeenCalled();
    expect(addButton()).toBeEnabled();
  });

  it("handles unexpected request errors", async () => {
    const ui = userEvent.setup();

    mocks.addTask.mockRejectedValue(
      new Error("Network failure")
    );

    const { onSuccess } = renderForm();

    await ui.type(
      taskInput(),
      "Update references"
    );

    await ui.click(addButton());

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent(
      "Something went wrong. Please try again."
    );

    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("prevents overlapping task submissions", async () => {
    const ui = userEvent.setup();

    let finish;

    mocks.addTask.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );

    const { onSuccess } = renderForm();

    await ui.type(
      taskInput(),
      "Revise methodology"
    );

    const form = taskInput().closest("form");

    fireEvent.submit(form);
    fireEvent.submit(form);

    expect(mocks.addTask).toHaveBeenCalledTimes(1);

    expect(
      screen.getByRole("button", {
        name: "Adding...",
      })
    ).toBeDisabled();

    finish(true);

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });

    expect(mocks.addTask).toHaveBeenCalledTimes(1);
  });
});
