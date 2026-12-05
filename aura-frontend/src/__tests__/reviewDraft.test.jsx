
import {
  render,
  screen,
  waitFor,
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import {
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { MemoryRouter } from "react-router-dom";

import SubmissionPanel from "../components/common/SubmissionPanel";

import {
  ProjectContext,
} from "../context/sharedProjectContext";

import {
  TEST_USER,
  TEST_PROJECT_ID,
} from "./testFixtures";

const projectId = String(TEST_PROJECT_ID);

const componentId = "8101";

const adviserName = "Dr. Academic Adviser";

const reviewerName = "Dr. Maria Santos";

const reviewNote =
  "Improve the research methodology.";

const project = {
  id: projectId,
  ownerId: String(TEST_USER.id),
  title: "Review Draft Test Project",
  adviser: adviserName,
  archived: false,
};

const members = [
  {
    id: "8102",
    projectId,
    userId: String(TEST_USER.id),
    name: TEST_USER.fullName,
    role: "Team Leader",
    accountRole: "student",
    registered: true,
    active: true,
    owner: true,
  },
];

const initialComponent = {
  id: componentId,
  projectId,
  name: "Chapter 3: Methodology",
  type: "Chapter",
  status: "Submitted",
  progress: 0,
  openTaskCount: 0,
  archived: false,
};

const firstSubmission = {
  id: "8201",
  projectId,
  componentId,
  version: 1,
  status: "Submitted",
  reference: "https://example.com/document-v1",
  notes: "Initial academic submission.",
  submittedBy: TEST_USER.fullName,
  submittedById: String(TEST_USER.id),
  submittedAt: "2026-12-01T08:00:00Z",
};

const secondSubmission = {
  ...firstSubmission,
  id: "8202",
  version: 2,
  status: "Resubmitted",
  reference: "https://example.com/document-v2",
  notes: "Updated academic submission.",
  submittedAt: "2026-12-02T08:00:00Z",
};

function createHarness() {
  const actions = {
    submitWork: vi.fn().mockResolvedValue(true),
    setApproval: vi.fn().mockResolvedValue(true),
  };

  function tree(
    component = initialComponent,
    submissions = [firstSubmission]
  ) {
    const data = {
      project,
      members,
      components: [component],
      submissions,
      tasks: [],
      feedback: [],
    };

    return (
      <MemoryRouter>
        <ProjectContext.Provider
          value={{
            data,
            user: TEST_USER,
            actions,
          }}
        >
          <SubmissionPanel
            component={component}
          />
        </ProjectContext.Provider>
      </MemoryRouter>
    );
  }

  const view = render(tree());

  function receiveNewSubmission() {
    const updatedComponent = {
      ...initialComponent,
      status: "Resubmitted",
    };

    const previousSubmission = {
      ...firstSubmission,
      status: "For Revision",
    };

    view.rerender(
      tree(
        updatedComponent,
        [
          previousSubmission,
          secondSubmission,
        ]
      )
    );
  }

  return {
    actions,
    receiveNewSubmission,
  };
}

function nameField() {
  return screen.getByLabelText(
    "External adviser name"
  );
}

function decisionField() {
  return screen.getByLabelText(
    "Review decision"
  );
}

function notesField() {
  return screen.getByLabelText(
    "Review notes"
  );
}

function saveButton() {
  return screen.getByRole("button", {
    name: "Save review decision",
  });
}

function resetButton() {
  return screen.getByRole("button", {
    name: "Reset review draft",
  });
}

async function fillReviewDraft(ui) {
  await ui.clear(nameField());

  await ui.type(
    nameField(),
    reviewerName
  );

  await ui.selectOptions(
    decisionField(),
    "For Revision"
  );

  await ui.type(
    notesField(),
    reviewNote
  );
}

describe("Submission review draft UI", () => {
  // UI01

  it("displays the current submission version", () => {
    createHarness();

    expect(
      screen.getByText(
        /Latest submission: Version 1/
      )
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "Reviewing submission version 1"
      )
    ).toBeInTheDocument();

    expect(nameField()).toHaveValue(
      adviserName
    );

    expect(decisionField()).toHaveValue("");

    expect(saveButton()).toBeDisabled();

    expect(
      screen.queryByText(
        "A newer submission is available."
      )
    ).not.toBeInTheDocument();
  });

  // UI02

  it("disables saving when the external reviewer name is missing", async () => {
    const ui = userEvent.setup();

    const { actions } = createHarness();

    await fillReviewDraft(ui);

    expect(saveButton()).toBeEnabled();

    await ui.clear(nameField());

    expect(saveButton()).toBeDisabled();

    await ui.type(nameField(), "   ");

    expect(saveButton()).toBeDisabled();

    await ui.click(saveButton());

    expect(
      actions.setApproval
    ).not.toHaveBeenCalled();
  });

  // UI03

  it("passes the selected submission and external reviewer to the review action", async () => {
    const ui = userEvent.setup();

    const { actions } = createHarness();

    await fillReviewDraft(ui);

    await ui.click(saveButton());

    await waitFor(() => {
      expect(
        actions.setApproval
      ).toHaveBeenCalledTimes(1);

      expect(
        actions.setApproval
      ).toHaveBeenCalledWith(
        componentId,
        "For Revision",
        reviewNote,
        firstSubmission.id,
        reviewerName
      );
    });

    await waitFor(() => {
      expect(decisionField()).toHaveValue("");
      expect(notesField()).toHaveValue("");
    });
  });

  // UI04

  it("preserves the original review target when a newer submission arrives", async () => {
    const ui = userEvent.setup();

    const {
      receiveNewSubmission,
    } = createHarness();

    await fillReviewDraft(ui);

    receiveNewSubmission();

    expect(
      screen.getByText(
        /Latest submission: Version 2/
      )
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "Reviewing submission version 1"
      )
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "A newer submission is available."
      )
    ).toBeInTheDocument();

    expect(decisionField()).toHaveValue(
      "For Revision"
    );

    expect(notesField()).toHaveValue(
      reviewNote
    );

    expect(resetButton()).toBeEnabled();
  });

  // UI05

  it("blocks editing and saving a stale review draft", async () => {
    const ui = userEvent.setup();

    const {
      actions,
      receiveNewSubmission,
    } = createHarness();

    await fillReviewDraft(ui);

    expect(saveButton()).toBeEnabled();

    receiveNewSubmission();

    expect(nameField()).toBeDisabled();

    expect(decisionField()).toBeDisabled();

    expect(notesField()).toBeDisabled();

    expect(saveButton()).toBeDisabled();

    await ui.click(saveButton());

    expect(
      actions.setApproval
    ).not.toHaveBeenCalled();
  });

  // UI06

  it("clears a stale draft and targets the latest submission after reset", async () => {
    const ui = userEvent.setup();

    const {
      actions,
      receiveNewSubmission,
    } = createHarness();

    await fillReviewDraft(ui);

    receiveNewSubmission();

    await ui.click(resetButton());

    expect(
      screen.queryByText(
        "A newer submission is available."
      )
    ).not.toBeInTheDocument();

    expect(
      screen.getByText(
        "Reviewing submission version 2"
      )
    ).toBeInTheDocument();

    expect(nameField()).toHaveValue(
      adviserName
    );

    expect(decisionField()).toHaveValue("");

    expect(notesField()).toHaveValue("");

    expect(nameField()).toBeEnabled();

    expect(decisionField()).toBeEnabled();

    expect(notesField()).toBeEnabled();

    expect(saveButton()).toBeDisabled();

    expect(
      actions.setApproval
    ).not.toHaveBeenCalled();

    await fillReviewDraft(ui);

    await ui.click(saveButton());

    await waitFor(() => {
      expect(
        actions.setApproval
      ).toHaveBeenCalledTimes(1);

      expect(
        actions.setApproval
      ).toHaveBeenCalledWith(
        componentId,
        "For Revision",
        reviewNote,
        secondSubmission.id,
        reviewerName
      );
    });
  });
});
