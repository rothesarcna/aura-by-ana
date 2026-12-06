import { useState, useEffect } from "react";
import { useProject } from "../../context/ProjectContext";
import { useAuth } from "../../context/AuthContext";
import { changePassword, updateProfile, sendVerification } from "../../services/authService";
import { formatDate } from "../../components/ui";
import { Card } from "../../components/ui";

export default function Account({ view }) {
  const { selectedProject } = useProject();
  const { user, refreshUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [emailPassword, setEmailPassword] = useState("");
  const requestVerification = async () => {
    if (busy) return;
    setBusy(true); setMsg(null);
    try { const result = await sendVerification(); setMsg({type: "success", text: result.message}); }
    catch (err) { setMsg({type: "error", text: err.message}); }
    finally { setBusy(false); }
  };

  // Split fullName into parts for the granular first, middle, last name inputs
  const nameParts = (user?.fullName ?? "").trim().split(" ");
  const initialFirst = nameParts[0] ?? "";
  const initialLast = nameParts.length > 1 ? nameParts[nameParts.length - 1] : "";
  const initialMiddle = nameParts.length > 2 ? nameParts.slice(1, -1).join(" ") : "";

  const [form, setForm] = useState({
    firstName: initialFirst,
    middleName: initialMiddle,
    lastName: initialLast,
    email: user?.email ?? "",
    studentId: user?.studentId ?? ""
  });

  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [msg, setMsg] = useState(null); // { type, text }

  useEffect(() => {
    if (user) {
      const parts = (user.fullName ?? "").trim().split(" ");
      setForm({
        firstName: parts[0] ?? "",
        middleName: parts.length > 2 ? parts.slice(1, -1).join(" ") : "",
        lastName: parts.length > 1 ? parts[parts.length - 1] : "",
        email: user.email ?? "",
        studentId: user.studentId ?? ""
      });
    }
  }, [user]);

  const saveProfile = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      if (!form.firstName.trim() || !form.lastName.trim()) {
        throw new Error("First and last names are required.");
      }
      if (!/^\S+@\S+\.\S+$/.test(form.email)) {
        throw new Error("Enter a valid email address.");
      }

      const combinedFullName = `${form.firstName.trim()} ${form.middleName ? form.middleName.trim() + " " : ""}${form.lastName.trim()}`;

      await updateProfile({
        fullName: combinedFullName,
        email: form.email.trim(),
        studentId: form.studentId.trim(),
        currentPassword: emailPassword
      });
      await refreshUser();
      setEmailPassword("");
      setMsg({ type: "success", text: "Profile updated successfully." });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      if (!pw.current) throw new Error("Enter your current password.");
      if (pw.next.length < 8) throw new Error("New password must be at least 8 characters.");
      if (pw.next !== pw.confirm) throw new Error("New passwords do not match.");
      await changePassword(pw.current, pw.next);
      await refreshUser();
      setPw({ current: "", next: "", confirm: "" });
      setMsg({ type: "success", text: "Password changed successfully." });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const alertBox = msg && <div className={`alert ${msg.type}`} style={{ marginBottom: 16 }}>{msg.text}</div>;

  return (
    <div className="account-page">
      {alertBox}

      <Card title="Your profile">
        <dl className="meta-grid">
          <div><dt>Full name</dt><dd>{user?.fullName || "User Name"}</dd></div>
          <div><dt>Student ID</dt><dd>{user?.studentId || "â€”"}</dd></div>
          <div><dt>Email</dt><dd>{user?.email || "â€”"}</dd></div>
          <div><dt>Course / Program</dt><dd>{user?.course || "â€”"}</dd></div>
          <div><dt>Role</dt><dd className="cap">{user?.role || "Student"}</dd></div>
        </dl>
      </Card>

      <Card title="Email verification">
        <p>{user?.emailVerified ? "Your email is verified." : "Verify your email to enable password recovery."}</p>
        {!user?.emailVerified && <button type="button" className="btn small" disabled={busy} onClick={requestVerification}>Send verification email</button>}
        <button type="button" className="btn small" disabled={busy} onClick={async () => { try { await refreshUser(); } catch (err) { setMsg({type:"error",text:err.message}); } }}>Refresh status</button>
      </Card>
      <div className="grid-2">
        <div className="stack">
          <Card title="Personal information">
            <p className="muted">Update your account information. Changes are saved to the server.</p>
            <form className="form wide" onSubmit={saveProfile}>
              <div className="form-grid cols-3">
                <label>
                  First name
                  <input type="text" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
                </label>
                <label>
                  Middle name
                  <input type="text" value={form.middleName} onChange={(e) => setForm({ ...form, middleName: e.target.value })} />
                </label>
                <label>
                  Last name
                  <input type="text" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
                </label>
              </div>
              <div className="form-grid cols-2">
                <label>
                  Email address
                  <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </label>
                <label>
                  Student ID number
                  <input type="text" value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })} />
                </label>
              </div>
              {form.email.trim().toLowerCase() !== (user?.email || "").toLowerCase() && <label>Confirm current password to change email<input type="password" autoComplete="current-password" required value={emailPassword} onChange={e => setEmailPassword(e.target.value)} /></label>}
              <div>
                <button className="btn small" type="submit" disabled={busy}>Save changes</button>
              </div>
            </form>
          </Card>

          <Card title="Password">
            <p className="muted">Keep your account secure with a strong password (at least 8 characters).</p>
            <form className="form wide" onSubmit={savePassword}>
              <label>
                Current password
                <input type="password" autoComplete="current-password" value={pw.current}
                  onChange={(e) => setPw({ ...pw, current: e.target.value })} />
              </label>
              <label>
                New password
                <input type="password" autoComplete="new-password" value={pw.next}
                  onChange={(e) => setPw({ ...pw, next: e.target.value })} />
              </label>
              <label>
                Confirm new password
                <input type="password" autoComplete="new-password" value={pw.confirm}
                  onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
              </label>
              <div>
                <button className="btn small" type="submit" disabled={busy}>Change password</button>
              </div>
              <small className="muted">
                Last changed: {user?.passwordChangedAt ? formatDate(user.passwordChangedAt) : "â€”"}
              </small>
            </form>
          </Card>
        </div>

        <div className="stack">
          <Card title="Team">
            <div className="stack">
              <div>
                <dt className="field-label">Project &amp; Group</dt>
                <dd className="field-value">
                  {selectedProject ? `${selectedProject.title} â€“ ${selectedProject.subjectSection}` : "No Project Selected"}
                </dd>
              </div>
              <div>
                <dt className="field-label">Members</dt>
                <dd className="field-value">
                  {selectedProject?.members && selectedProject.members.length > 0 ? (
                    <ul className="bullets">
                      {selectedProject.members.map((member, idx) => (
                        <li key={idx}>{member}</li>
                      ))}
                    </ul>
                  ) : (
                    <span>{user?.fullName || "â€”"}</span>
                  )}
                </dd>
              </div>
            </div>
          </Card>

          <Card>
            <div className="danger-zone">
              <h4>Danger zone</h4>
              <p>
                Account deletion is currently unavailable while project ownership and historical records are protected.
              </p>
              <button type="button" className="btn danger small" disabled>
                Delete my account
              </button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

