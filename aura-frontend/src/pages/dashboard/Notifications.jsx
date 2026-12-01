import { useState } from "react";
import { useProject } from "../../context/ProjectContext";
import { Card, Empty, formatDate } from "../../components/ui";

const CATEGORY = Object.freeze({
  "new-feedback": "feedback",
  reminders: "reminder",
  deadlines: "deadline",
  approvals: "approval",
  "team-activity": "team",
});

const ICON = Object.freeze({
  feedback: "💬",
  reminder: "⏰",
  deadline: "📅",
  approval: "✅",
  team: "👥",
});

export default function Notifications({ view }) {
  const {
    data = {},
    settings = {},
    actions = {},
  } = useProject();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const category = CATEGORY[view] || "feedback";

  const items = (data.notifications || [])
    .filter(
      (notification) =>
        notification.category === category
    )
    .sort(
      (a, b) =>
        String(b.date || "").localeCompare(
          String(a.date || "")
        )
    );

  const unreadCount = items.filter(
    (notification) => !notification.read
  ).length;

  const execute = async (operation) => {
    if (busy) return;

    setBusy(true);
    setError("");

    try {
      const result = await operation();

      if (result === null || result === false) {
        setError(
          "Unable to update notifications. Please try again."
        );
      }
    } catch {
      setError(
        "Unable to update notifications. Please try again."
      );
    } finally {
      setBusy(false);
    }
  };

  if (settings.notify?.[category] === false) {
    return (
      <Card>
        <Empty
          text="This notification type is turned off in Settings → Notification Preferences."
        />
      </Card>
    );
  }

  return (
    <Card
      title={`${unreadCount} unread`}
      action={
        <button
          type="button"
          className="btn ghost small"
          disabled={busy || unreadCount === 0}
          onClick={() =>
            execute(() =>
              actions.markAllRead(category)
            )
          }
        >
          {busy
            ? "Updating..."
            : "Mark all as read"}
        </button>
      }
    >
      {error && (
        <p role="alert" className="muted">
          {error}
        </p>
      )}

      {items.length === 0 && (
        <Empty text="No notifications." />
      )}

      {items.map((notification) => (
        <button
          key={notification.id}
          type="button"
          className={`notif ${
            notification.read ? "" : "unread"
          }`}
          disabled={busy || notification.read}
          onClick={() =>
            execute(() =>
              actions.markRead(notification.id)
            )
          }
          aria-label={
            notification.read
              ? notification.text
              : `Mark as read: ${notification.text}`
          }
        >
          <span aria-hidden="true">
            {ICON[notification.category] || "🔔"}
          </span>

          <span className="notif-text">
            {notification.text}

            <small className="muted">
              {notification.projectTitle
                ? `${notification.projectTitle} · `
                : ""}

              {notification.date
                ? formatDate(notification.date)
                : ""}
            </small>
          </span>

          {!notification.read && (
            <i className="dot" aria-hidden="true" />
          )}
        </button>
      ))}
    </Card>
  );
}