import {
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import {
  projectApi,
  mapNotification,
} from "../services/projectApi";

import { installFakeServer } from "./fakeServer";
import { TEST_USER } from "./testFixtures";

const EVENT_CATEGORIES = [
  ["NEW_FEEDBACK", "feedback"],
  ["CLARIFICATION", "feedback"],
  ["CLARIFICATION_PENDING", "feedback"],
  ["TASK_ASSIGNED", "team"],
  ["TASK_OVERDUE", "reminder"],
  ["TASK_DUE_SOON", "reminder"],
  ["STATUS_CHANGED", "approval"],
  ["WORK_SUBMITTED", "approval"],
  ["WORK_RESUBMITTED", "approval"],
  ["DEADLINE", "deadline"],
  ["SECTION_OVERDUE", "deadline"],
  ["DOCUMENT_ADDED", "team"],
  ["DOCUMENT_UPLOADED", "team"],
  ["DOCUMENT_UPDATED", "team"],
  ["DOCUMENT_REMOVED", "team"],
  ["MEMBER_ADDED", "team"],
  ["MEMBER_REACTIVATED", "team"],
  ["MEMBER_UPDATED", "team"],
  ["MEMBER_REMOVED", "team"],
];

function notification(overrides = {}) {
  return {
    id: 90001,
    userId: TEST_USER.id,
    type: "NEW_FEEDBACK",
    message: "New academic feedback",
    read: false,
    createdAt: "2026-12-01T08:00:00Z",
    projectId: null,
    projectTitle: "",
    ...overrides,
  };
}

describe("notification event mapping", () => {
  it.each(EVENT_CATEGORIES)(
    "maps %s to %s",
    (type, category) => {
      const result = mapNotification(
        notification({ type })
      );

      expect(result.category).toBe(category);
      expect(result.type).toBe(type);
    }
  );

  it("handles unknown notification types", () => {
    expect(
      mapNotification(
        notification({ type: "UNKNOWN_EVENT" })
      ).category
    ).toBe("team");
  });

  it("preserves notification message", () => {
    expect(
      mapNotification(notification()).text
    ).toBe("New academic feedback");
  });

  it("preserves read status", () => {
    expect(
      mapNotification(
        notification({ read: true })
      ).read
    ).toBe(true);
  });

  it("preserves project information", () => {
    const result = mapNotification(
      notification({
        projectId: 12,
        projectTitle: "Campus Attendance System",
      })
    );

    expect(result.projectId).toBe("12");

    expect(result.projectTitle).toBe(
      "Campus Attendance System"
    );
  });

  it("preserves notification date", () => {
    expect(
      mapNotification(notification()).date
    ).toBe("2026-12-01T08:00:00Z");
  });
});

describe("notification API integration", () => {
  let server;

  beforeEach(() => {
    server = installFakeServer({
      authenticated: true,
      seeded: true,
    });

    server.notifications.length = 0;

    server.notifications.push(
      notification(),
      notification({
        id: 90002,
        type: "WORK_SUBMITTED",
        message: "Work submitted",
      }),
      notification({
        id: 90003,
        type: "TASK_OVERDUE",
        message: "Task overdue",
      }),
      notification({
        id: 90004,
        userId: 999999,
        message: "Private notification",
      })
    );
  });

  it("retrieves only the current user's notifications", async () => {
    const result =
      await projectApi.listNotifications();

    expect(result).toHaveLength(3);

    expect(
      result.some(
        (item) => item.id === "90004"
      )
    ).toBe(false);
  });

  it("marks one notification as read", async () => {
    const result =
      await projectApi.markNotificationRead(90001);

    expect(result.read).toBe(true);

    expect(server.notifications[0].read).toBe(true);
    expect(server.notifications[1].read).toBe(false);
  });

  it("persists read status after another request", async () => {
    await projectApi.markNotificationRead(90001);

    const result =
      await projectApi.listNotifications();

    expect(
      result.find(
        (item) => item.id === "90001"
      ).read
    ).toBe(true);
  });

  it("preserves the original read timestamp", async () => {
    await projectApi.markNotificationRead(90001);

    const firstRead =
      server.notifications[0].readAt;

    await projectApi.markNotificationRead(90001);

    expect(firstRead).toBeTruthy();

    expect(
      server.notifications[0].readAt
    ).toBe(firstRead);
  });

  it("marks selected notifications as read", async () => {
    const result =
      await projectApi.markNotificationsRead([
        90001,
        90002,
      ]);

    expect(result).toHaveLength(2);

    expect(
      result.every((item) => item.read)
    ).toBe(true);

    expect(server.notifications[2].read).toBe(false);
  });

  it("uses a single request for a batch operation", async () => {
    await projectApi.markNotificationsRead([
      90001,
      90002,
    ]);

    const requests = server.requests.filter(
      (request) =>
        request.method === "patch" &&
        request.url === "/notifications/read-batch"
    );

    expect(requests).toHaveLength(1);
  });

  it("handles duplicate notification IDs", async () => {
    const result =
      await projectApi.markNotificationsRead([
        90001,
        90001,
      ]);

    expect(result).toHaveLength(1);
    expect(result[0].read).toBe(true);
  });

  it("rejects empty batches", async () => {
    await expect(
      projectApi.markNotificationsRead([])
    ).rejects.toBeDefined();
  });

  it("rejects invalid notification IDs", async () => {
    await expect(
      projectApi.markNotificationsRead([-1])
    ).rejects.toBeDefined();
  });

  it("rejects batches exceeding 500 IDs", async () => {
    await expect(
      projectApi.markNotificationsRead(
        Array.from(
          { length: 501 },
          (_, index) => index + 1
        )
      )
    ).rejects.toBeDefined();
  });

  it("rejects missing notifications", async () => {
    await expect(
      projectApi.markNotificationRead(999999)
    ).rejects.toBeDefined();
  });

  it("rejects another user's notification", async () => {
    await expect(
      projectApi.markNotificationRead(90004)
    ).rejects.toBeDefined();

    expect(server.notifications[3].read).toBe(false);
  });

  it("rejects unauthorized batches without partial changes", async () => {
    await expect(
      projectApi.markNotificationsRead([
        90001,
        90004,
      ])
    ).rejects.toBeDefined();

    expect(server.notifications[0].read).toBe(false);
    expect(server.notifications[3].read).toBe(false);
  });

  it("marks all accessible notifications as read", async () => {
    const result =
      await projectApi.markAllNotificationsRead();

    expect(result).toHaveLength(3);

    expect(
      result.every((item) => item.read)
    ).toBe(true);
  });

  it("does not modify another user's notifications during mark all", async () => {
    await projectApi.markAllNotificationsRead();

    expect(server.notifications[3].read).toBe(false);
  });

  it("hides notifications from unavailable projects", async () => {
    server.notifications.push(
      notification({
        id: 90005,
        projectId: 999999,
      })
    );

    const result =
      await projectApi.listNotifications();

    expect(
      result.some(
        (item) => item.id === "90005"
      )
    ).toBe(false);
  });

  it("rejects read operations for unavailable projects", async () => {
    server.notifications.push(
      notification({
        id: 90005,
        projectId: 999999,
      })
    );

    await expect(
      projectApi.markNotificationRead(90005)
    ).rejects.toBeDefined();
  });

  it("returns an empty list when no notifications exist", async () => {
    server.notifications.length = 0;

    expect(
      await projectApi.listNotifications()
    ).toEqual([]);
  });
});