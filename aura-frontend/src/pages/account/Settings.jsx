import { Link, useNavigate } from "react-router-dom";
import { useProject } from "../../context/ProjectContext";
import { Card, Toggle } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { useState } from "react";


const NOTIFY_OPTIONS = [
  ["feedback", "New feedback", "When feedback or a clarification request is recorded."],
  ["reminder", "Revision reminders", "Reminders about unfinished revision tasks."],
  ["deadline", "Upcoming deadlines", "Alerts before a component is due."],
  ["approval", "Adviser approval updates", "When approval is requested, approved, or rejected."],
  ["team", "Team activity", "Uploads, assignments, and status changes by teammates."],
];

export default function Settings({ view }) {
  const { settings, setSettings, actions, user } = useProject();
  const navigate = useNavigate();

  const { logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  const handleLogout = async () => {
    if (loggingOut) return;

    setLoggingOut(true);
    setLogoutError("");

    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (err) {
      setLogoutError(
        err.message || "Unable to sign out."
      );
    } finally {
      setLoggingOut(false);
    }
  };

  if (view === "notifications") {
    return (
      <Card>
        <p className="muted">On this browser, turned-off types are hidden from the bell counter and the Notifications pages.</p>
        {NOTIFY_OPTIONS.map(([key, label, hint]) => (
          <Toggle
            key={key}
            label={label}
            hint={hint}
            checked={settings.notify?.[key] !== false}
            onChange={(v) => setSettings((s) => ({ ...s, notify: { ...s.notify, [key]: v } }))}
          />
        ))}
      </Card>
    );
  }

  if (view === "display") {
    return (
      <Card>
        <div className="form">
          <label>
            Theme
            <select value={settings.theme} onChange={(e) => setSettings({ theme: e.target.value })}>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
        </div>
        <Toggle
          label="Compact layout"
          hint="Smaller spacing and text so more fits on screen."
          checked={!!settings.compact}
          onChange={(v) => setSettings({ compact: v })}
        />
      </Card>
    );
  }

  if (view === "privacy") {
    return (
      <>
        <Card title="Privacy">
          <p className="muted">Activity and email visibility controls are not yet enforced by the server. Project access is governed by project membership.</p>
        </Card>
        <Card title="Security">
          <p className="muted">
            Signed in as <b>{user?.email || user?.fullName}</b>. Change your password from{" "}
            <Link to="/dashboard/account/profile">Account</Link>.
          </p>
          <div className="btn-row">
            <button
              type="button"
              className="btn ghost"
              onClick={handleLogout}
              disabled={loggingOut}
            >
              {loggingOut
                ? "Signing out..."
                : "Sign out on this device"}
            </button>

            {logoutError && (
              <p className="alert error" role="alert">
                {logoutError}
              </p>
            )}
          </div>
        </Card>
      </>
    );
  }

  // general
  return (
    <>
      <Card title="Browser data">
        <p className="muted">
          Clearing browser data removes local files and links and preferences. Server projects, documents, notifications and member responsibilities are not deleted.
        </p>
        <div className="btn-row">
          <button
            className="btn danger"
            onClick={() => {
              if (window.confirm("Clear browser-local preferences? This cannot be undone.")) {
                actions.resetData();
              }
            }}
          >
            Clear browser data
          </button>
        </div>
      </Card>
    </>
  );
}
