
import { useEffect, useState, useCallback } from "react";
import { invitationApi } from "../../services/invitationApi";
import { errorMessage } from "../../services/apiClient";
import "./InstructorInbox.css";

export default function InstructorInbox({ onRefreshProjects }) {
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadInvitations = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const incoming =
        await invitationApi.listIncomingInvitations();

      setInvitations(incoming);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInvitations();
  }, [loadInvitations]);

  async function respond(invitation, accept) {
    if (busyId !== null || loading) return;

    setBusyId(invitation.id);
    setError("");
    setMessage("");

    try {
      if (accept) {
        await invitationApi.acceptInvitation(invitation.id);
      } else {
        await invitationApi.declineInvitation(invitation.id);
      }

      setInvitations((current) =>
        current.filter((item) => item.id !== invitation.id)
      );

      setMessage(
        accept
          ? `You are now an instructor for ${invitation.projectTitle}.`
          : `Invitation from ${invitation.projectTitle} declined.`
      );

      if (accept) {
        try {
          await onRefreshProjects?.();
        } catch {
          setError(
            "Invitation accepted, but projects could not refresh. Please refresh the page."
          );
        }
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  function formatDate(value) {
    if (!value) return "Date unavailable";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? "Date unavailable"
      : date.toLocaleDateString(undefined, {
          year: "numeric",
          month: "short",
          day: "numeric",
        });
  }

  return (
    <section
      className="card instructor-inbox"
      aria-labelledby="instructor-inbox-title"
    >
      <div className="instructor-inbox-header">
        <div>
          <h2 id="instructor-inbox-title">
            Project Invitations
            <span className="instructor-inbox-count">
              {invitations.length}
            </span>
          </h2>

          <p className="muted">
            Review requests from students who would
            like you to supervise their academic projects.
          </p>
        </div>

        <button
          type="button"
          className="btn ghost small"
          onClick={loadInvitations}
          disabled={loading || busyId !== null}
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error && (
        <div className="alert error" role="alert">
          {error}
        </div>
      )}

      {message && (
        <div className="instructor-inbox-success" role="status">
          {message}
        </div>
      )}

      {loading ? (
        <div className="instructor-inbox-empty" role="status">
          Loading invitations...
        </div>
      ) : invitations.length === 0 && !error ? (
        <div className="instructor-inbox-empty">
          <strong>No pending invitations</strong>
          <p className="muted">
            New supervision requests will appear here.
          </p>
        </div>
      ) : (
        <div className="instructor-inbox-list">
          {invitations.map((invitation) => (
            <article
              key={invitation.id}
              className="instructor-inbox-item"
            >
              <div className="instructor-inbox-item-header">
                <div>
                  <h3>{invitation.projectTitle}</h3>
                  <p className="muted">
                    Invited by {invitation.invitedByName}
                  </p>
                </div>

                <span className="instructor-inbox-pending">
                  Pending
                </span>
              </div>

              <p className="muted">
                Received {formatDate(invitation.createdAt)}
              </p>

              <p>
                Accepting this invitation gives you
                instructor access to this academic project.
              </p>

              <div className="instructor-inbox-actions">
                <button
                  type="button"
                  className="btn ghost small"
                  disabled={busyId !== null || loading}
                  onClick={() => respond(invitation, false)}
                >
                  Decline
                </button>

                <button
                  type="button"
                  className="btn small"
                  disabled={busyId !== null || loading}
                  onClick={() => respond(invitation, true)}
                >
                  {busyId === invitation.id
                    ? "Processing..."
                    : "Accept invitation"}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
