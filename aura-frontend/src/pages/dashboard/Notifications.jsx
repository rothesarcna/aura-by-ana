import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useProject } from "../../context/ProjectContext";
import { Card, Empty, formatDate } from "../../components/ui";
import Icon from "../../components/Icons";

import {
  resolveNotificationDestination,
} from "../../utils/notificationNavigation";

import "./Notifications.css";

const CATEGORIES = [
  { value: "all", label: "All types" },
  { value: "feedback", label: "Feedback" },
  { value: "reminder", label: "Revision reminders" },
  { value: "deadline", label: "Deadlines" },
  { value: "approval", label: "Submission updates" },
  { value: "team", label: "Team activity" },
];

const CATEGORY_ICONS = {
  feedback: "journal",
  reminder: "actions",
  deadline: "sections",
  approval: "send",
  team: "team",
};

export default function Notifications() {
  const {
    data = {},
    settings = {},
    actions = {},
    projects = [],
    setSelectedProject,
  } = useProject();

  const navigate = useNavigate();

  const [filter, setFilter] = useState("all");
  const [category, setCategory] = useState("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const busyRef = useRef(false);

  const notifications = (data.notifications || [])
    .filter(
      (notification) =>
        settings.notify?.[notification.category] !== false
    )
    .sort((a, b) =>
      String(b.date || "").localeCompare(
        String(a.date || "")
      )
    );

  const unreadCount = notifications.filter(
    (notification) => !notification.read
  ).length;

  const items = notifications.filter((notification) => {
    const matchesRead =
      filter === "all" || !notification.read;

    const matchesCategory =
      category === "all" ||
      notification.category === category;

    return matchesRead && matchesCategory;
  });

  const execute = async (operation) => {
    if (busyRef.current) return;

    busyRef.current = true;
    setBusy(true);
    setError("");

    try {
      await operation();
    } catch (err) {
      setError(
        err.message ||
          "Unable to update notifications. Please try again."
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const openNotification = (notification) =>
    execute(async () => {
      const project = projects.find(
        (item) =>
          notification.projectId != null &&
          String(item.id) ===
            String(notification.projectId) &&
          !item.archived
      );

      if (notification.projectId != null && !project) {
        throw new Error(
          "This project is no longer available."
        );
      }

      let destination = "/dashboard/overview";

      if (project) {
        const workspace =
          await actions.openNotificationWorkspace(
            project.id
          );

        destination = resolveNotificationDestination(
          notification,
          workspace,
          project.id
        );
      }

      if (!notification.read) {
        const result = await actions.markRead(
          notification.id
        );

        if (result !== true) {
          throw new Error(
            "Unable to open this notification. Please try again."
          );
        }
      }

      if (!project) {
        setSelectedProject(null);
      }

      navigate(destination);
    });

  const markVisibleAsRead = () =>
    execute(async () => {
      const ids = items
        .filter((notification) => !notification.read)
        .map((notification) => notification.id);

      if (!ids.length) return;

      const result =
        await actions.markNotificationsRead(ids);

      if (result !== true) {
        throw new Error(
          "Some notifications could not be updated. Please try again."
        );
      }
    });

  return (
    <div className="notifications-page">
      <header className="notifications-heading">
        <div>
          <h1>Notifications</h1>
          <p className="muted">
            Stay updated with your academic projects.
          </p>
        </div>

        <button
          type="button"
          className="btn ghost small"
          disabled={
            busy ||
            !items.some((notification) => !notification.read)
          }
          onClick={markVisibleAsRead}
        >
          {busy
            ? "Updating..."
            : "Mark visible as read"}
        </button>
      </header>

      <Card>
        <div className="notifications-toolbar">
          <div
            className="notifications-filters"
            aria-label="Notification filters"
          >
            <button
              type="button"
              className={
                filter === "all" ? "active" : ""
              }
              aria-pressed={filter === "all"}
              onClick={() => setFilter("all")}
            >
              All
            </button>

            <button
              type="button"
              className={
                filter === "unread" ? "active" : ""
              }
              aria-pressed={filter === "unread"}
              onClick={() => setFilter("unread")}
            >
              Unread ({unreadCount})
            </button>
          </div>

          <select
            className="notifications-category"
            aria-label="Notification type"
            value={category}
            onChange={(event) =>
              setCategory(event.target.value)
            }
          >
            {CATEGORIES.map((item) => (
              <option
                key={item.value}
                value={item.value}
              >
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <p
          className="muted notifications-summary"
          aria-live="polite"
        >
          {items.length}{" "}
          {items.length === 1
            ? "notification"
            : "notifications"}
          {" · "}
          {unreadCount} unread
        </p>

        {error && (
          <p
            className="notifications-error"
            role="alert"
          >
            {error}
          </p>
        )}

        {items.length === 0 && (
          <Empty
            text={
              filter === "unread"
                ? "You're all caught up!"
                : "No notifications to display."
            }
          />
        )}

        <div className="notifications-list">
          {items.map((notification) => (
            <button
              key={notification.id}
              type="button"
              className={`notif notification-item ${
                notification.read ? "" : "unread"
              }`}
              disabled={busy}
              onClick={() =>
                openNotification(notification)
              }
              aria-label={`Open notification: ${notification.text}`}
            >
              <span className="notification-icon">
                <Icon
                  name={
                    CATEGORY_ICONS[
                      notification.category
                    ] || "history"
                  }
                  size={20}
                />
              </span>

              <span className="notif-text">
                <span className="notification-message">
                  {notification.text}
                </span>

                <small className="muted">
                  {[
                    notification.projectTitle,
                    notification.date
                      ? formatDate(notification.date)
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>

                <small className="notification-type">
                  {CATEGORIES.find(
                    (item) =>
                      item.value ===
                      notification.category
                  )?.label || "Project update"}
                </small>
              </span>

              {!notification.read && (
                <i
                  className="dot"
                  aria-label="Unread"
                />
              )}

              <span
                className="notification-arrow"
                aria-hidden="true"
              >
                ›
              </span>
            </button>
          ))}
        </div>
      </Card>
    </div>
  );
}