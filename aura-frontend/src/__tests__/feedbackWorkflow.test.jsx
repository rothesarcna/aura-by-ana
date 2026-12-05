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




/* =====================================================
   SUBMISSION-GENERATED FEEDBACK INTEGRATION
   ===================================================== */

describe("submission-generated feedback integration", () => {
  const pid = TEST_PROJECT_ID;

  let server;
  let section;

  const reviewNote =
    "Strengthen the research methodology.";

  const revisedNote =
    "Strengthen the methodology and explain sampling.";

  beforeEach(async () => {
    server = installFakeServer({
      authenticated: true,
      seeded: true,
    });

    section = await projectApi.createComponent(
      pid,
      {
        name: "Submission Integration Section",
        type: "Chapter",
        description: "Academic revision workflow",
        dueDate: "2027-12-01",
      }
    );

    localStorage.setItem(
      `aura_remote_v1:${TEST_USER.id}`,
      JSON.stringify({
        selectedId: String(pid),
      })
    );
  });

  function sameRecordId(a, b) {
    return (
      a != null &&
      b != null &&
      String(a) === String(b)
    );
  }

  function sectionFeedback() {
    return server.feedback.filter(
      (item) =>
        sameRecordId(item.projectId, pid) &&
        sameRecordId(
          item.componentId,
          section.id
        )
    );
  }

  function activeSectionFeedback() {
    return sectionFeedback().filter(
      (item) =>
        !item.archived &&
        item.status !== "Superseded"
    );
  }

  function generatedFeedback() {
    const records =
      activeSectionFeedback().filter(
        (item) =>
          item.sourceSubmissionId != null
      );

    expect(records).toHaveLength(1);

    return records[0];
  }

  let currentSubmissionId;

  async function submitSection() {
    const submission = await projectApi.addSubmission(
      pid,
      section.id,
      {
        reference:
          "https://example.com/research-document",

        notes:
          "Academic submission for review.",
      }
    );

    currentSubmissionId = submission.id;

    return submission;
  }

  async function reviewSection(
    status,
    note = reviewNote
  ) {
    expect(currentSubmissionId).toBeTruthy();

    return projectApi.setComponentStatus(
      pid,
      section.id,
      status,
      note,
      currentSubmissionId,
      "External Academic Adviser"
    );
  }

  async function requestRevision() {
    const submission =
      await submitSection();

    await reviewSection("For Revision");

    return {
      submission,
      feedback: generatedFeedback(),
    };
  }

  function openIntegrationRoute(path) {
    cleanup();

    window.history.pushState(
      {},
      "",
      path
    );

    return render(<App />);
  }

  function openFeedbackDetails(id) {
    return openIntegrationRoute(
      `/dashboard/feedback/details?id=${id}` +
      `&componentId=${section.id}`
    );
  }

  function openSectionWorkspace() {
    return openIntegrationRoute(
      `/dashboard/components/details?id=${section.id}`
    );
  }

  async function createManualFeedback() {
    return projectApi.createFeedback(
      pid,
      {
        componentId: Number(section.id),
        type: "Feedback",
        text: "Check the document formatting.",
        givenBy: "Research Adviser",
      }
    );
  }

  // FS01

  it("does not generate feedback on initial submission", async () => {
    const submission =
      await submitSection();

    expect(submission.status).toBe(
      "Submitted"
    );

    expect(sectionFeedback()).toHaveLength(0);
  });

  // FS02

  it("does not generate feedback for Under Review", async () => {
    await submitSection();

    const result = await reviewSection(
      "Under Review",
      "Review has started."
    );

    expect(result.status).toBe(
      "Under Review"
    );

    expect(sectionFeedback()).toHaveLength(0);
  });

  // FS03

  it("creates feedback linked to the reviewed submission", async () => {
    const {
      submission,
      feedback,
    } = await requestRevision();

    expect(
      String(feedback.sourceSubmissionId)
    ).toBe(String(submission.id));

    expect(
      String(feedback.componentId)
    ).toBe(String(section.id));

    expect(
      String(feedback.projectId)
    ).toBe(String(pid));

    expect(feedback.text).toBe(
      reviewNote
    );

    expect(feedback.status).toBe(
      "Open"
    );

    expect(feedback.version).toBe(1);

    expect(
      String(feedback.recordedByUserId)
    ).toBe(String(TEST_USER.id));

    expect(sectionFeedback()).toHaveLength(1);
  });

  // FS04

  it("does not duplicate feedback on repeated revision decisions", async () => {
    const { feedback } =
      await requestRevision();

    await reviewSection("For Revision");

    expect(sectionFeedback()).toHaveLength(1);

    expect(
      String(generatedFeedback().id)
    ).toBe(String(feedback.id));
  });

  // FS05

  it("does not generate feedback on approval", async () => {
    await submitSection();

    const result = await reviewSection(
      "Approved",
      "Academic requirements satisfied."
    );

    expect(result.status).toBe(
      "Approved"
    );

    expect(sectionFeedback()).toHaveLength(0);
  });

  // FS06

  it("rejects revision decisions without instructions", async () => {
    await submitSection();

    await expect(
      reviewSection("For Revision", "   ")
    ).rejects.toBeDefined();

    expect(sectionFeedback()).toHaveLength(0);

    const current = server.components.find(
      (item) =>
        sameRecordId(item.id, section.id)
    );

    expect(current.status).toBe(
      "Submitted"
    );
  });

  // FS07

  it("preserves submission origin across feedback versions", async () => {
    const {
      submission,
      feedback,
    } = await requestRevision();

    const revised =
      await projectApi.reviseFeedback(
        pid,
        feedback.id,
        {
          text: revisedNote,
          reason:
            "Additional adviser instructions",
        }
      );

    expect(revised.version).toBe(2);

    expect(
      String(revised.sourceSubmissionId)
    ).toBe(String(submission.id));

    expect(
      revised.sourceSubmissionVersion
    ).toBe(1);

    expect(
      revised.sourceReviewSource
    ).toBe("EXTERNAL_ADVISER");

    expect(
      String(revised.previousFeedbackId)
    ).toBe(String(feedback.id));

    expect(
      sectionFeedback().find(
        (item) =>
          sameRecordId(item.id, feedback.id)
      ).status
    ).toBe("Superseded");

    expect(
      activeSectionFeedback()
    ).toHaveLength(1);
  });

  // FS08

  it("keeps manual feedback independent of submission reviews", async () => {
    const { feedback } =
      await requestRevision();

    const manual =
      await createManualFeedback();

    expect(manual.id).not.toBe(
      String(feedback.id)
    );

    expect(
      manual.sourceSubmissionId
    ).toBe("");

    expect(
      manual.sourceSubmissionVersion
    ).toBeNull();

    expect(
      manual.sourceReviewSource
    ).toBeNull();

    expect(
      sectionFeedback()
    ).toHaveLength(2);
  });

  // FS09

  it("displays the originating submission in feedback details", async () => {
    const { feedback } =
      await requestRevision();

    openFeedbackDetails(feedback.id);

    expect(
      await screen.findByText(
        "This feedback originated from a formal submission review."
      )
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "Submission version 1",
        { exact: true }
      )
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "External adviser decision",
        { exact: true }
      )
    ).toBeInTheDocument();
  });

  // FS10

  it("navigates from the submission panel to its linked feedback", async () => {
    const ui = userEvent.setup();

    const { feedback } =
      await requestRevision();

    openSectionWorkspace();

    const panelUser = userEvent.setup();

    const submissionPanel = await screen.findByRole(
      "button",
      {
        name: /^Submission & Review/i,
      }
    );

    if (submissionPanel.getAttribute("aria-expanded") !== "true") {
      await panelUser.click(submissionPanel);
    }

    const link =
      await screen.findByRole(
        "link",
        {
          name: "View revision feedback",
        }
      );

    const destination = new URL(
      link.getAttribute("href"),
      window.location.origin
    );

    expect(destination.pathname).toBe(
      "/dashboard/feedback/details"
    );

    expect(
      destination.searchParams.get("id")
    ).toBe(String(feedback.id));

    expect(
      destination.searchParams.get("componentId")
    ).toBe(String(section.id));

    await ui.click(link);

    expect(
      await screen.findByText(
        "This feedback originated from a formal submission review."
      )
    ).toBeInTheDocument();

    expect(
      new URLSearchParams(
        window.location.search
      ).get("id")
    ).toBe(String(feedback.id));
  });

  // FS11

  it("does not display a submission origin for manual feedback", async () => {
    const manual =
      await createManualFeedback();

    openFeedbackDetails(manual.id);

    expect(
      await screen.findByText(
        manual.text,
        {
          exact: true,
          selector: "p.fb-text",
        }
      )
    ).toBeInTheDocument();

    expect(manual.sourceSubmissionId).toBe("");
    expect(manual.sourceSubmissionVersion).toBeNull();
    expect(manual.sourceReviewSource).toBeNull();

    expect(
      screen.queryByText(
        "This feedback originated from a formal submission review."
      )
    ).not.toBeInTheDocument();
  });

  // FS12

  it("links to the latest feedback version from the submission panel", async () => {
    const { feedback } =
      await requestRevision();

    const revised =
      await projectApi.reviseFeedback(
        pid,
        feedback.id,
        {
          text: revisedNote,
          reason:
            "Additional adviser instructions",
        }
      );

    openSectionWorkspace();

    const panelUser = userEvent.setup();

    const submissionPanel = await screen.findByRole(
      "button",
      {
        name: /^Submission & Review/i,
      }
    );

    if (submissionPanel.getAttribute("aria-expanded") !== "true") {
      await panelUser.click(submissionPanel);
    }

    const link =
      await screen.findByRole(
        "link",
        {
          name: "View revision feedback",
        }
      );

    const destination = new URL(
      link.getAttribute("href"),
      window.location.origin
    );

    expect(
      destination.searchParams.get("id")
    ).toBe(String(revised.id));

    expect(
      destination.searchParams.get("id")
    ).not.toBe(String(feedback.id));

    expect(
      destination.searchParams.get("componentId")
    ).toBe(String(section.id));
  });
});

