import { useEffect, useState } from "react";
import { Card, formatDate } from "../../components/ui";
import { invitationApi } from "../../services/invitationApi";
import { errorMessage } from "../../services/apiClient";
import "./InstructorInvitations.css";

const labels = { PENDING: "Pending", ACCEPTED: "Accepted", DECLINED: "Declined", CANCELLED: "Cancelled" };
const descriptions = { PENDING: "Awaiting instructor acceptance", ACCEPTED: "Invitation accepted", DECLINED: "Invitation declined", CANCELLED: "Invitation cancelled" };
const initials = name => (name || "?").trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0).toUpperCase()).join("");

export default function InstructorInvitations({ projectId, canInvite, instructors = [], onRefresh }) {
  const [items, setItems] = useState([]);
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!canInvite || !projectId) return;
    let active = true;
    setLoading(true);
    setError("");
    invitationApi.listProjectInvitations(projectId)
      .then(list => { if (active) { setItems(list); setLoaded(true); } })
      .catch(err => { if (active) setError(errorMessage(err)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [projectId, canInvite, version]);

  async function mutate(action, message) {
    if (busy || loading || !canInvite) return false;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await action();
      setItems(previous => [result, ...previous.filter(item => item.id !== result.id)]);
      setNotice(message);
      setVersion(v => v + 1);
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (await mutate(() => invitationApi.inviteInstructor(projectId, email.trim()), "Invitation sent.")) setEmail("");
  }

  async function refresh() {
    setNotice("");
    setError("");
    setBusy(true);
    try { await onRefresh?.(); }
    catch (err) { setError(errorMessage(err)); }
    finally { setVersion(v => v + 1); setBusy(false); }
  }

  return (
    <Card title="Academic Supervision">
      <div className="aura-supervision">
        <p className="muted">Optional academic supervision. Your team can continue working without an instructor.</p>
        {instructors.length ? instructors.map(member => (
          <div key={member.id} className="aura-supervision-person">
            <span className="avatar big">{initials(member.name)}</span>
            <div className="aura-supervision-identity"><strong>{member.name}</strong><small className="muted">{member.email}</small></div>
            <span className="aura-supervision-status accepted">Connected</span>
          </div>
        )) : <div className="aura-supervision-empty"><strong>No instructor connected.</strong><small className="muted">An instructor gains project access after accepting an invitation.</small></div>}
        {canInvite && <>
          {error && <div className="alert error" role="alert">{error}</div>}
          {notice && <div className="aura-supervision-notice" role="status">{notice}</div>}
          <form className="form aura-supervision-form" onSubmit={submit}>
            <label>Registered instructor email<input type="email" required maxLength={255} value={email} onChange={event => setEmail(event.target.value)} disabled={busy || loading} placeholder="instructor@example.com" /></label>
            <div className="btn-row"><button className="btn" type="submit" disabled={busy || loading}>{busy ? "Please wait..." : "Invite Instructor"}</button></div>
          </form>
          <div className="aura-supervision-heading"><h3>Invitation history</h3><button className="btn ghost small" type="button" disabled={busy || loading} onClick={refresh}>Refresh</button></div>
          {loading && <p className="muted" role="status">Loading invitations...</p>}
          {!loading && loaded && items.length === 0 && <div className="aura-supervision-empty"><small className="muted">No invitations yet.</small></div>}
          {items.map(item => (
            <div key={item.id} className="aura-supervision-invitation">
              <div className="aura-supervision-person">
                <span className="avatar big">{initials(item.recipientName || item.recipientEmail)}</span>
                <div className="aura-supervision-identity"><strong>{item.recipientName || item.recipientEmail}</strong><small className="muted">{item.recipientEmail}</small></div>
                <span className={`aura-supervision-status ${String(item.status).toLowerCase()}`}>{labels[item.status] || item.status}</span>
              </div>
              {item.createdAt && <small className="muted">Invited {formatDate(item.createdAt)}</small>}
              {item.respondedAt && <small className="muted">Updated {formatDate(item.respondedAt)}</small>}
              <div className="aura-supervision-footer"><small className="muted">{descriptions[item.status] || item.status}</small>
                {item.status === "PENDING" && <button className="btn ghost small danger" type="button" disabled={busy || loading} onClick={() => mutate(() => invitationApi.cancelInvitation(item.id), "Invitation cancelled.")}>Cancel invitation</button>}
              </div>
            </div>
          ))}
        </>}
      </div>
    </Card>
  );
}
