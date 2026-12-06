import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { requestPasswordReset, resetPassword, verifyEmail } from "../../services/authService";
import auraLogo from "../../assets/aura.png";
import anaLogo from "../../assets/ana.png";
import "./Auth.css";
import "./AccountSecurityPreview.css";

export default function AccountSecurityPreview({ view, role }) {
  const location = useLocation();
  const token = new URLSearchParams(location.search).get("token") || "";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const reset = view === "reset";
  const verify = view === "verify";
  const title = reset ? "Reset password" : verify ? "Verify your email" : "Forgot password?";
  const validToken = /^[A-Za-z0-9_-]{43}$/.test(token);
  async function submit(event) {
    event.preventDefault();
    if (busy || done) return;
    setBusy(true); setError(false); setMessage("");
    try {
      let result;
      if (reset) {
        if (!validToken) throw new Error("Open the reset link from your email.");
        if (password.length < 8 || new TextEncoder().encode(password).length > 72) throw new Error("Use at least 8 characters and at most 72 UTF-8 bytes.");
        if (password !== confirm) throw new Error("Passwords do not match.");
        result = await resetPassword(token, password);
      } else if (verify) {
        if (!validToken) throw new Error("Open the verification link from your email.");
        result = await verifyEmail(token);
      } else {
        result = await requestPasswordReset(email);
      }
      setMessage(result.message); setDone(true); setPassword(""); setConfirm("");
    } catch (err) { setError(true); setMessage(err.message); }
    finally { setBusy(false); }
  }
  return (
    <div className="auth-layout">
      <header className="auth-header">
        <div className="auth-header-brand"><img src={anaLogo} alt="ANA Logo" className="auth-header-logo" /><span className="auth-header-title">AURA Platform</span></div>
        <Link className="nav-link" to="/login" state={{ role }}>Back to login</Link>
      </header>
      <main className="auth-security-body">
        <form className="auth-card auth-security-card" onSubmit={submit}>
          <div className="auth-card-header"><img src={auraLogo} alt="AURA Logo" className="auth-card-logo" /><h2>{title}</h2><p className="auth-card-sub">Account security</p></div>
          {!done && <>
            <p className="auth-security-notice">{reset ? "Choose a new password using your email reset link." : verify ? "Sign in and request a verification email from your account settings. Then open the link in your inbox." : "Password recovery is available for verified email addresses."}</p>
            {reset && validToken && <>
              <div className="auth-field"><label htmlFor="reset-password">New password</label><input id="reset-password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} /></div>
              <div className="auth-field"><label htmlFor="reset-confirm">Confirm password</label><input id="reset-confirm" type="password" autoComplete="new-password" required value={confirm} onChange={e => setConfirm(e.target.value)} /></div>
            </>}
            {!reset && !verify && <div className="auth-field"><label htmlFor="recovery-email">Email address</label><input id="recovery-email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></div>}
            {(!reset && !verify || validToken) && <button className="auth-btn" type="submit" disabled={busy}>{busy ? "Please wait..." : reset ? "Reset password" : verify ? "Verify email" : "Send reset link"}</button>}
            {reset && !validToken && <p className="auth-switch"><Link to="/login?security=forgot">Request a reset link</Link></p>}
          </>}
          {message && <p role={error ? "alert" : "status"} className="auth-security-notice">{message}</p>}
          <p className="auth-switch"><Link to="/login" state={{ role }}>Back to login</Link></p>
        </form>
      </main>
    </div>
  );
}
