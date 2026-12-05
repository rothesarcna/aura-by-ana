
import React from "react";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
  within,
  act,
} from "@testing-library/react";

import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from "vitest";

import InstructorInbox from "../pages/dashboard/InstructorInbox";
import { invitationApi } from "../services/invitationApi";

vi.mock("../services/invitationApi", () => ({
  invitationApi: {
    listIncomingInvitations: vi.fn(),
    acceptInvitation: vi.fn(),
    declineInvitation: vi.fn(),
  },
}));

vi.mock("../services/apiClient", () => ({
  errorMessage: (error) =>
    error?.message || "Something went wrong.",
}));

const invitation = {
  id: "1",
  projectId: "3",
  projectTitle: "Lease Likely",
  invitedById: "1",
  invitedByName: "Project Leader",
  recipientId: "18",
  recipientName: "ADVISER TEST 2",
  recipientEmail: "adviser2@gmail.com",
  status: "PENDING",
  createdAt: "2026-12-04T06:57:57Z",
  respondedAt: null,
};

const secondInvitation = {
  ...invitation,
  id: "2",
  projectId: "4",
  projectTitle: "Sample Research Project",
  invitedById: "2",
  invitedByName: "Second Project Leader",
};

function renderInbox(overrides = {}) {
  const props = {
    onRefreshProjects: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };

  render(<InstructorInbox {...props} />);

  return props;
}

async function acceptInvitation() {
  const button = await screen.findByRole("button", {
    name: "Accept invitation",
  });

  fireEvent.click(button);
}

async function declineInvitation() {
  const button = await screen.findByRole("button", {
    name: "Decline",
  });

  fireEvent.click(button);
}

describe("Instructor Invitation Inbox", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    invitationApi.listIncomingInvitations
      .mockResolvedValue([invitation]);

    invitationApi.acceptInvitation
      .mockResolvedValue({
        ...invitation,
        status: "ACCEPTED",
        respondedAt: "2026-12-04T07:10:23Z",
      });

    invitationApi.declineInvitation
      .mockResolvedValue({
        ...invitation,
        status: "DECLINED",
        respondedAt: "2026-12-04T07:10:23Z",
      });
  });

  afterEach(() => {
    cleanup();
  });

  // 1
  it("renders the Project Invitations heading", async () => {
    renderInbox();

    expect(
      screen.getByRole("heading", {
        name: /Project Invitations/,
      })
    ).toBeTruthy();

    await screen.findByText("Lease Likely");
  });

  // 2
  it("loads incoming invitations on mount", async () => {
    renderInbox();

    await waitFor(() => {
      expect(
        invitationApi.listIncomingInvitations
      ).toHaveBeenCalledTimes(1);
    });

    await screen.findByText("Lease Likely");
  });

  // 3
  it("displays the invited project title", async () => {
    renderInbox();

    expect(
      await screen.findByText("Lease Likely")
    ).toBeTruthy();
  });

  // 4
  it("displays the inviting student's name", async () => {
    renderInbox();

    expect(
      await screen.findByText("Invited by Project Leader")
    ).toBeTruthy();
  });

  // 5
  it("displays the pending invitation status", async () => {
    renderInbox();

    expect(
      await screen.findByText("Pending")
    ).toBeTruthy();
  });

  // 6
  it("displays the invitation date", async () => {
    renderInbox();

    const formattedDate = new Date(
      invitation.createdAt
    ).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });

    expect(
      await screen.findByText(
        `Received ${formattedDate}`
      )
    ).toBeTruthy();
  });

  // 7
  it("handles an unavailable invitation date", async () => {
    invitationApi.listIncomingInvitations
      .mockResolvedValue([
        {
          ...invitation,
          createdAt: null,
        },
      ]);

    renderInbox();

    expect(
      await screen.findByText(
        "Received Date unavailable"
      )
    ).toBeTruthy();
  });

  // 8
  it("handles an invalid invitation date", async () => {
    invitationApi.listIncomingInvitations
      .mockResolvedValue([
        {
          ...invitation,
          createdAt: "invalid-date",
        },
      ]);

    renderInbox();

    expect(
      await screen.findByText(
        "Received Date unavailable"
      )
    ).toBeTruthy();
  });

  // 9
  it("shows an empty state when no invitations exist", async () => {
    invitationApi.listIncomingInvitations
      .mockResolvedValue([]);

    renderInbox();

    expect(
      await screen.findByText("No pending invitations")
    ).toBeTruthy();

    expect(
      screen.queryByRole("button", {
        name: "Accept invitation",
      })
    ).toBeNull();
  });

  // 10
  it("displays multiple incoming invitations", async () => {
    invitationApi.listIncomingInvitations
      .mockResolvedValue([
        invitation,
        secondInvitation,
      ]);

    renderInbox();

    expect(
      await screen.findByText("Lease Likely")
    ).toBeTruthy();

    expect(
      screen.getByText("Sample Research Project")
    ).toBeTruthy();

    expect(
      screen.getAllByRole("article")
    ).toHaveLength(2);
  });

  // 11
  it("displays the correct invitation count", async () => {
    invitationApi.listIncomingInvitations
      .mockResolvedValue([
        invitation,
        secondInvitation,
      ]);

    renderInbox();

    await screen.findByText("Lease Likely");

    const heading = screen.getByRole("heading", {
      name: /Project Invitations/,
    });

    expect(
      within(heading).getByText("2")
    ).toBeTruthy();
  });

  // 12
  it("accepts an invitation using its correct ID", async () => {
    renderInbox();

    await acceptInvitation();

    await waitFor(() => {
      expect(
        invitationApi.acceptInvitation
      ).toHaveBeenCalledWith("1");
    });
  });

  // 13
  it("displays a successful acceptance message", async () => {
    renderInbox();

    await acceptInvitation();

    expect(
      await screen.findByText(
        "You are now an instructor for Lease Likely."
      )
    ).toBeTruthy();
  });

  // 14
  it("removes an accepted invitation from the inbox", async () => {
    renderInbox();

    await acceptInvitation();

    await waitFor(() => {
      expect(
        screen.queryByRole("heading", {
          name: "Lease Likely",
        })
      ).toBeNull();
    });

    expect(
      await screen.findByText("No pending invitations")
    ).toBeTruthy();
  });

  // 15
  it("refreshes supervised projects after acceptance", async () => {
    const props = renderInbox();

    await acceptInvitation();

    await waitFor(() => {
      expect(
        props.onRefreshProjects
      ).toHaveBeenCalledTimes(1);
    });
  });

  // 16
  it("declines an invitation using its correct ID", async () => {
    renderInbox();

    await declineInvitation();

    await waitFor(() => {
      expect(
        invitationApi.declineInvitation
      ).toHaveBeenCalledWith("1");
    });
  });

  // 17
  it("displays a successful decline message", async () => {
    renderInbox();

    await declineInvitation();

    expect(
      await screen.findByText(
        "Invitation from Lease Likely declined."
      )
    ).toBeTruthy();
  });

  // 18
  it("removes a declined invitation from the inbox", async () => {
    renderInbox();

    await declineInvitation();

    expect(
      await screen.findByText("No pending invitations")
    ).toBeTruthy();

    expect(
      screen.queryByRole("heading", {
        name: "Lease Likely",
      })
    ).toBeNull();
  });

  // 19
  it("does not refresh supervised projects after decline", async () => {
    const props = renderInbox();

    await declineInvitation();

    await screen.findByText(
      "Invitation from Lease Likely declined."
    );

    expect(
      props.onRefreshProjects
    ).not.toHaveBeenCalled();
  });

  // 20
  it("preserves other invitations after acceptance", async () => {
    invitationApi.listIncomingInvitations
      .mockResolvedValue([
        invitation,
        secondInvitation,
      ]);

    renderInbox();

    const heading = await screen.findByRole(
      "heading",
      { name: "Lease Likely" }
    );

    const card = heading.closest("article");

    fireEvent.click(
      within(card).getByRole("button", {
        name: "Accept invitation",
      })
    );

    await screen.findByText(
      "You are now an instructor for Lease Likely."
    );

    expect(
      screen.getByText("Sample Research Project")
    ).toBeTruthy();

    expect(
      screen.getAllByRole("article")
    ).toHaveLength(1);
  });

  // 21
  it("preserves other invitations after decline", async () => {
    invitationApi.listIncomingInvitations
      .mockResolvedValue([
        invitation,
        secondInvitation,
      ]);

    renderInbox();

    const heading = await screen.findByRole(
      "heading",
      { name: "Lease Likely" }
    );

    const card = heading.closest("article");

    fireEvent.click(
      within(card).getByRole("button", {
        name: "Decline",
      })
    );

    await screen.findByText(
      "Invitation from Lease Likely declined."
    );

    expect(
      screen.getByText("Sample Research Project")
    ).toBeTruthy();

    expect(
      screen.getAllByRole("article")
    ).toHaveLength(1);
  });

  // 22
  it("displays invitation loading failures", async () => {
    invitationApi.listIncomingInvitations
      .mockRejectedValue(
        new Error("Unable to load invitations.")
      );

    renderInbox();

    expect(
      await screen.findByRole("alert")
    ).toBeTruthy();

    expect(
      screen.getByText("Unable to load invitations.")
    ).toBeTruthy();
  });

  // 23
  it("preserves an invitation when acceptance fails", async () => {
    invitationApi.acceptInvitation
      .mockRejectedValue(
        new Error("Invitation could not be accepted.")
      );

    renderInbox();

    await acceptInvitation();

    expect(
      await screen.findByText(
        "Invitation could not be accepted."
      )
    ).toBeTruthy();

    expect(
      screen.getByText("Lease Likely")
    ).toBeTruthy();

    expect(
      screen.getByRole("button", {
        name: "Accept invitation",
      }).disabled
    ).toBe(false);
  });

  // 24
  it("preserves an invitation when decline fails", async () => {
    invitationApi.declineInvitation
      .mockRejectedValue(
        new Error("Invitation could not be declined.")
      );

    renderInbox();

    await declineInvitation();

    expect(
      await screen.findByText(
        "Invitation could not be declined."
      )
    ).toBeTruthy();

    expect(
      screen.getByText("Lease Likely")
    ).toBeTruthy();

    expect(
      screen.getByRole("button", {
        name: "Decline",
      }).disabled
    ).toBe(false);
  });

  // 25
  it("handles project refresh failure after acceptance", async () => {
    renderInbox({
      onRefreshProjects: vi.fn().mockRejectedValue(
        new Error("Project refresh failed.")
      ),
    });

    await acceptInvitation();

    expect(
      await screen.findByText(
        "Invitation accepted, but projects could not refresh. Please refresh the page."
      )
    ).toBeTruthy();

    expect(
      screen.queryByRole("heading", {
        name: "Lease Likely",
      })
    ).toBeNull();

    expect(
      screen.getByText(
        "You are now an instructor for Lease Likely."
      )
    ).toBeTruthy();
  });

  // 26
  it("refreshes the incoming invitation list", async () => {
    invitationApi.listIncomingInvitations
      .mockResolvedValueOnce([])
      .mockResolvedValue([invitation]);

    renderInbox();

    await screen.findByText("No pending invitations");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Refresh",
      })
    );

    expect(
      await screen.findByText("Lease Likely")
    ).toBeTruthy();

    expect(
      invitationApi.listIncomingInvitations
    ).toHaveBeenCalledTimes(2);
  });

  // 27
  it("recovers from a loading failure after refresh", async () => {
    invitationApi.listIncomingInvitations
      .mockRejectedValueOnce(
        new Error("Network unavailable.")
      )
      .mockResolvedValue([invitation]);

    renderInbox();

    await screen.findByText("Network unavailable.");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Refresh",
      })
    );

    expect(
      await screen.findByText("Lease Likely")
    ).toBeTruthy();

    expect(
      screen.queryByRole("alert")
    ).toBeNull();
  });

  // 28
  it("disables refresh while invitations are loading", async () => {
    let resolveRequest;

    invitationApi.listIncomingInvitations
      .mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveRequest = resolve;
          })
      );

    renderInbox();

    expect(
      screen.getByText("Loading invitations...")
    ).toBeTruthy();

    expect(
      screen.getByRole("button", {
        name: "Refreshing...",
      }).disabled
    ).toBe(true);

    await act(async () => {
      resolveRequest([invitation]);
    });

    expect(
      await screen.findByText("Lease Likely")
    ).toBeTruthy();
  });

  // 29
  it("prevents duplicate acceptance while processing", async () => {
    let resolveRequest;

    invitationApi.acceptInvitation
      .mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveRequest = resolve;
          })
      );

    renderInbox();

    await acceptInvitation();

    const processingButton = screen.getByRole(
      "button",
      { name: "Processing..." }
    );

    expect(processingButton.disabled).toBe(true);

    fireEvent.click(processingButton);

    expect(
      invitationApi.acceptInvitation
    ).toHaveBeenCalledTimes(1);

    expect(
      screen.getByRole("button", {
        name: "Decline",
      }).disabled
    ).toBe(true);

    expect(
      screen.getByRole("button", {
        name: "Refresh",
      }).disabled
    ).toBe(true);

    await act(async () => {
      resolveRequest({
        ...invitation,
        status: "ACCEPTED",
      });
    });

    expect(
      await screen.findByText("No pending invitations")
    ).toBeTruthy();
  });

  // 30
  it("prevents duplicate decline while processing", async () => {
    let resolveRequest;

    invitationApi.declineInvitation
      .mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveRequest = resolve;
          })
      );

    renderInbox();

    await declineInvitation();

    const declineButton = screen.getByRole(
      "button",
      { name: "Decline" }
    );

    expect(declineButton.disabled).toBe(true);

    fireEvent.click(declineButton);

    expect(
      invitationApi.declineInvitation
    ).toHaveBeenCalledTimes(1);

    expect(
      screen.getByRole("button", {
        name: "Processing...",
      }).disabled
    ).toBe(true);

    await act(async () => {
      resolveRequest({
        ...invitation,
        status: "DECLINED",
      });
    });

    expect(
      await screen.findByText("No pending invitations")
    ).toBeTruthy();
  });
});
