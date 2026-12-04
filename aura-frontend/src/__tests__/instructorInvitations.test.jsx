
import React from "react";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from "@testing-library/react";

import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from "vitest";

import InstructorInvitations from "../pages/team/InstructorInvitations";
import { invitationApi } from "../services/invitationApi";

vi.mock("../services/invitationApi", () => ({
  invitationApi: {
    listProjectInvitations: vi.fn(),
    inviteInstructor: vi.fn(),
    cancelInvitation: vi.fn(),
  },
}));

vi.mock("../services/apiClient", () => ({
  errorMessage: (error) =>
    error?.message || "Something went wrong.",
}));

const invitation = {
  id: "1",
  projectId: "3",
  projectTitle: "Sample Capstone Project",
  invitedById: "1",
  invitedByName: "Project Leader",
  recipientId: "18",
  recipientName: "ADVISER TEST 2",
  recipientEmail: "adviser2@gmail.com",
  status: "PENDING",
  createdAt: "2026-12-04T06:57:57Z",
  respondedAt: null,
};

const instructor = {
  id: "18",
  name: "ADVISER TEST 2",
  email: "adviser2@gmail.com",
  accountRole: "adviser",
  registered: true,
  active: true,
};

function renderPanel(overrides = {}) {
  const props = {
    projectId: "3",
    canInvite: true,
    instructors: [],
    onRefresh: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };

  render(<InstructorInvitations {...props} />);

  return props;
}

async function ready() {
  await waitFor(() => {
    expect(
      screen.getByRole("button", {
        name: "Invite Instructor",
      }).disabled
    ).toBe(false);
  });
}

async function sendInvitation(
  email = "adviser2@gmail.com"
) {
  await ready();

  fireEvent.change(
    screen.getByLabelText(
      "Registered instructor email"
    ),
    {
      target: { value: email },
    }
  );

  fireEvent.click(
    screen.getByRole("button", {
      name: "Invite Instructor",
    })
  );
}

describe("Academic Supervision", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    invitationApi.listProjectInvitations
      .mockResolvedValue([]);

    invitationApi.inviteInstructor
      .mockResolvedValue(invitation);

    invitationApi.cancelInvitation
      .mockResolvedValue({
        ...invitation,
        status: "CANCELLED",
        respondedAt: "2026-12-04T07:00:00Z",
      });
  });

  afterEach(() => {
    cleanup();
  });

  it("renders the Academic Supervision section", async () => {
    renderPanel();

    expect(
      screen.getByText("Academic Supervision")
    ).toBeTruthy();

    await ready();
  });

  it("explains that instructor supervision is optional", async () => {
    renderPanel();

    expect(
      screen.getByText(
        /Your team can continue working without an instructor/
      )
    ).toBeTruthy();

    await ready();
  });

  it("shows an empty instructor state", async () => {
    renderPanel();

    expect(
      screen.getByText("No instructor connected.")
    ).toBeTruthy();

    await ready();
  });

  it("displays a connected instructor", async () => {
    renderPanel({
      instructors: [instructor],
    });

    expect(
      screen.getByText(instructor.name)
    ).toBeTruthy();

    expect(
      screen.getByText(instructor.email)
    ).toBeTruthy();

    expect(
      screen.getByText("Connected")
    ).toBeTruthy();

    await ready();
  });

  it("loads invitations for the current project", async () => {
    renderPanel();

    await waitFor(() => {
      expect(
        invitationApi.listProjectInvitations
      ).toHaveBeenCalledWith("3");
    });

    await ready();
  });

  it("shows an empty invitation history", async () => {
    renderPanel();

    expect(
      await screen.findByText("No invitations yet.")
    ).toBeTruthy();
  });

  it("hides invitation controls from unauthorized members", () => {
    renderPanel({
      canInvite: false,
    });

    expect(
      screen.queryByRole("button", {
        name: "Invite Instructor",
      })
    ).toBeNull();

    expect(
      screen.queryByText("Invitation history")
    ).toBeNull();

    expect(
      invitationApi.listProjectInvitations
    ).not.toHaveBeenCalled();
  });

  it("allows unauthorized members to view connected instructors", () => {
    renderPanel({
      canInvite: false,
      instructors: [instructor],
    });

    expect(
      screen.getByText(instructor.name)
    ).toBeTruthy();

    expect(
      screen.getByText("Connected")
    ).toBeTruthy();
  });

  it("displays pending invitation details", async () => {
    invitationApi.listProjectInvitations
      .mockResolvedValue([invitation]);

    renderPanel();

    expect(
      await screen.findByText(
        invitation.recipientName
      )
    ).toBeTruthy();

    expect(
      screen.getByText("Pending")
    ).toBeTruthy();

    expect(
      screen.getByText(
        "Awaiting instructor acceptance"
      )
    ).toBeTruthy();
  });

  it("sends an invitation to the registered instructor", async () => {
    invitationApi.listProjectInvitations
      .mockResolvedValueOnce([])
      .mockResolvedValue([invitation]);

    renderPanel();

    await sendInvitation();

    await waitFor(() => {
      expect(
        invitationApi.inviteInstructor
      ).toHaveBeenCalledWith(
        "3",
        "adviser2@gmail.com"
      );
    });

    expect(
      await screen.findByText("Invitation sent.")
    ).toBeTruthy();

    await ready();
  });

  it("clears the email field after successful invitation", async () => {
    invitationApi.listProjectInvitations
      .mockResolvedValueOnce([])
      .mockResolvedValue([invitation]);

    renderPanel();

    await sendInvitation();

    await waitFor(() => {
      expect(
        screen.getByLabelText(
          "Registered instructor email"
        ).value
      ).toBe("");
    });

    await ready();
  });

  it("refreshes invitation history after sending", async () => {
    invitationApi.listProjectInvitations
      .mockResolvedValueOnce([])
      .mockResolvedValue([invitation]);

    renderPanel();

    await sendInvitation();

    await waitFor(() => {
      expect(
        invitationApi.listProjectInvitations
          .mock.calls.length
      ).toBeGreaterThanOrEqual(2);
    });

    expect(
      await screen.findByText("Pending")
    ).toBeTruthy();
  });

  it("displays duplicate invitation errors", async () => {
    invitationApi.inviteInstructor
      .mockRejectedValue(
        new Error("A pending invitation already exists.")
      );

    renderPanel();

    await sendInvitation();

    expect(
      await screen.findByRole("alert")
    ).toBeTruthy();

    expect(
      screen.getByText(
        "A pending invitation already exists."
      )
    ).toBeTruthy();
  });

  it("displays unregistered instructor errors", async () => {
    invitationApi.inviteInstructor
      .mockRejectedValue(
        new Error("No registered account found.")
      );

    renderPanel();

    await sendInvitation("unknown@example.com");

    expect(
      await screen.findByText(
        "No registered account found."
      )
    ).toBeTruthy();
  });

  it("displays student account rejection errors", async () => {
    invitationApi.inviteInstructor
      .mockRejectedValue(
        new Error("Only instructors can be invited.")
      );

    renderPanel();

    await sendInvitation("student@example.com");

    expect(
      await screen.findByText(
        "Only instructors can be invited."
      )
    ).toBeTruthy();
  });

  it("preserves the entered email after failure", async () => {
    invitationApi.inviteInstructor
      .mockRejectedValue(
        new Error("Invitation failed.")
      );

    renderPanel();

    await sendInvitation();

    await screen.findByRole("alert");

    expect(
      screen.getByLabelText(
        "Registered instructor email"
      ).value
    ).toBe("adviser2@gmail.com");
  });

  it("cancels a pending invitation", async () => {
    const cancelled = {
      ...invitation,
      status: "CANCELLED",
    };

    invitationApi.listProjectInvitations
      .mockResolvedValueOnce([invitation])
      .mockResolvedValue([cancelled]);

    renderPanel();

    await ready();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Cancel invitation",
      })
    );

    await waitFor(() => {
      expect(
        invitationApi.cancelInvitation
      ).toHaveBeenCalledWith("1");
    });

    expect(
      await screen.findByText("Cancelled")
    ).toBeTruthy();

    await ready();
  });

  it.each([
    ["ACCEPTED", "Accepted"],
    ["DECLINED", "Declined"],
    ["CANCELLED", "Cancelled"],
  ])(
    "does not allow cancellation of %s invitations",
    async (status, label) => {
      invitationApi.listProjectInvitations
        .mockResolvedValue([
          {
            ...invitation,
            status,
          },
        ]);

      renderPanel();

      expect(
        await screen.findByText(label)
      ).toBeTruthy();

      expect(
        screen.queryByRole("button", {
          name: "Cancel invitation",
        })
      ).toBeNull();
    }
  );

  it("allows reinvitation after cancellation", async () => {
    invitationApi.listProjectInvitations
      .mockResolvedValueOnce([
        {
          ...invitation,
          status: "CANCELLED",
        },
      ])
      .mockResolvedValue([invitation]);

    renderPanel();

    await screen.findByText("Cancelled");

    await sendInvitation();

    expect(
      await screen.findByText("Pending")
    ).toBeTruthy();

    await ready();
  });

  it("refreshes project data and invitation history", async () => {
    const props = renderPanel();

    await ready();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Refresh",
      })
    );

    await waitFor(() => {
      expect(props.onRefresh)
        .toHaveBeenCalledTimes(1);

      expect(
        invitationApi.listProjectInvitations
          .mock.calls.length
      ).toBeGreaterThanOrEqual(2);
    });

    await ready();
  });

  it("handles invitation history loading failures", async () => {
    invitationApi.listProjectInvitations
      .mockRejectedValue(
        new Error("Unable to load invitations.")
      );

    renderPanel();

    expect(
      await screen.findByText(
        "Unable to load invitations."
      )
    ).toBeTruthy();
  });

  it("disables invitation submission while loading", async () => {
    let resolveRequest;

    invitationApi.listProjectInvitations
      .mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveRequest = resolve;
          })
      );

    renderPanel();

    expect(
      screen.getByRole("button", {
        name: "Invite Instructor",
      }).disabled
    ).toBe(true);

    expect(
      screen.getByText("Loading invitations...")
    ).toBeTruthy();

    resolveRequest([]);

    await ready();
  });
});
