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
  render,
  screen,
  waitFor,
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import TaskStatusControl from "../components/common/TaskStatusControl";

const mocks = vi.hoisted(() => ({
  setTaskStatus: vi.fn(),
  clearError: vi.fn(),
}));

vi.mock("../context/ProjectContext", () => ({
  useProject: () => ({
    actions: {
      setTaskStatus: mocks.setTaskStatus,
    },
    clearError: mocks.clearError,
  }),
}));

const defaultTask = {
  id: "task-1",
  title: "Update literature review",
  status: "To Do",
  archived: false,
};

const defaultComponent = {
  id: "section-1",
  status: "For Revision",
  archived: false,
};

function renderControl({
  task = {},
  component = {},
  canUpdate = true,
  disabled = false,
  execute,
  readOnlyContent,
} = {}) {
  return render(
    <TaskStatusControl
      task={{
        ...defaultTask,
        ...task,
      }}
      component={{
        ...defaultComponent,
        ...component,
      }}
      permissions={{
        canUpdateTask: () => canUpdate,
      }}
      disabled={disabled}
      execute={execute}
      readOnlyContent={readOnlyContent}
    />
  );
}

function statusControl() {
  return screen.getByRole("combobox", {
    name: "Status for Update literature review",
  });
}

describe("Shared task status control", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    mocks.setTaskStatus.mockResolvedValue(true);
  });

  afterEach(() => {
    cleanup();
  });

  it("displays the current task status", () => {
    renderControl();

    expect(statusControl()).toHaveValue("To Do");
  });

  it("provides all four supported task statuses", () => {
    renderControl();

    const options = screen
      .getAllByRole("option")
      .map((option) => option.value);

    expect(options).toEqual([
      "To Do",
      "In Progress",
      "Needs Clarification",
      "Done",
    ]);
  });

  it("updates an authorized task", async () => {
    const ui = userEvent.setup();

    renderControl();

    await ui.selectOptions(
      statusControl(),
      "In Progress"
    );

    expect(mocks.setTaskStatus).toHaveBeenCalledWith(
      "task-1",
      "In Progress"
    );

    expect(mocks.setTaskStatus).toHaveBeenCalledTimes(1);
  });

  it("allows an authorized task to be completed", async () => {
    const ui = userEvent.setup();

    renderControl();

    await ui.selectOptions(
      statusControl(),
      "Done"
    );

    expect(mocks.setTaskStatus).toHaveBeenCalledWith(
      "task-1",
      "Done"
    );
  });

  it("does not save an unchanged status", async () => {
    const ui = userEvent.setup();

    renderControl();

    await ui.selectOptions(
      statusControl(),
      "To Do"
    );

    expect(mocks.setTaskStatus).not.toHaveBeenCalled();
  });

  it("renders read-only status when permission is denied", () => {
    renderControl({
      canUpdate: false,
    });

    expect(
      screen.queryByRole("combobox")
    ).not.toBeInTheDocument();

    expect(
      screen.getByText("To Do")
    ).toBeInTheDocument();

    expect(mocks.setTaskStatus).not.toHaveBeenCalled();
  });

  it("supports custom read-only status content", () => {
    renderControl({
      canUpdate: false,
      readOnlyContent: (
        <span>Read-only task status</span>
      ),
    });

    expect(
      screen.getByText("Read-only task status")
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("combobox")
    ).not.toBeInTheDocument();
  });

  it("prevents editing archived tasks", () => {
    renderControl({
      task: {
        archived: true,
      },
    });

    expect(
      screen.queryByRole("combobox")
    ).not.toBeInTheDocument();
  });

  it("prevents editing tasks in archived sections", () => {
    renderControl({
      component: {
        archived: true,
      },
    });

    expect(
      screen.queryByRole("combobox")
    ).not.toBeInTheDocument();
  });

  it("prevents reopening completed tasks in approved sections", () => {
    renderControl({
      task: {
        status: "Done",
      },
      component: {
        status: "Approved",
      },
    });

    expect(
      screen.queryByRole("combobox")
    ).not.toBeInTheDocument();

    expect(
      screen.getByText("Done")
    ).toBeInTheDocument();
  });

  it("only allows completion of unfinished tasks in approved sections", () => {
    renderControl({
      task: {
        status: "In Progress",
      },
      component: {
        status: "Approved",
      },
    });

    const options = screen
      .getAllByRole("option")
      .map((option) => option.value);

    expect(options).toEqual([
      "In Progress",
      "Done",
    ]);
  });

  it("honors the externally disabled state", () => {
    renderControl({
      disabled: true,
    });

    expect(statusControl()).toBeDisabled();
  });

  it("disables the control while saving", async () => {
    const ui = userEvent.setup();

    let finish;

    mocks.setTaskStatus.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );

    renderControl();

    await ui.selectOptions(
      statusControl(),
      "Done"
    );

    expect(statusControl()).toBeDisabled();

    expect(
      screen.getByText("Saving...")
    ).toBeInTheDocument();

    finish(true);

    await waitFor(() => {
      expect(statusControl()).not.toBeDisabled();
    });
  });

  it("displays an error when the update is rejected", async () => {
    const ui = userEvent.setup();

    mocks.setTaskStatus.mockResolvedValue(null);

    renderControl();

    await ui.selectOptions(
      statusControl(),
      "Done"
    );

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent(
      "Unable to update the task. Please try again."
    );

    expect(statusControl()).not.toBeDisabled();
  });

  it("handles unexpected request failures", async () => {
    const ui = userEvent.setup();

    mocks.setTaskStatus.mockRejectedValue(
      new Error("Network failure")
    );

    renderControl();

    await ui.selectOptions(
      statusControl(),
      "Done"
    );

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent(
      "Unable to update the task. Please try again."
    );
  });

  it("supports the existing Team execution handler", async () => {
    const ui = userEvent.setup();

    const execute = vi.fn(
      async (operation) => operation()
    );

    renderControl({
      execute,
    });

    await ui.selectOptions(
      statusControl(),
      "Done"
    );

    expect(execute).toHaveBeenCalledTimes(1);

    expect(mocks.setTaskStatus).toHaveBeenCalledWith(
      "task-1",
      "Done"
    );
  });
});