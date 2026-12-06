import { useState } from "react";
import { Link } from "react-router-dom";
import auraLogo from "../../assets/aura.png";
import anaLogo from "../../assets/ana.png";
import "./Auth.css";
import "./AccountSecurityPreview.css";

export default function AccountSecurityPreview({ view, role }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  const reset = view === "reset";
  const verify = view === "verify";
  const title = reset ? "Reset password" : verify ? "Verify your email" : "Forgot password?";
  function submit(event) {
    event.preventDefault();
    if (reset) {
      if (password.length < 8) return setMessage("Use at least 8 characters.");
      if (password !== confirm) return setMessage("Passwords do not match.");
      setPassword(""); setConfirm("");
      setMessage("Validation passed. No password was changed; secure reset is not enabled.");
    } else {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setMessage("Enter a valid email address.");
      setMessage("Email format is valid. No email was sent; email delivery is not enabled.");
    }
  }
  return (
    <div className="auth-layout">
      <header className="auth-header">
        <div className="auth-header-brand"><img src={anaLogo} alt="ANA Logo" className="auth-header-logo" /><span className="auth-header-title">AURA Platform</span></div>
        <Link className="nav-link" to="/login" state={{ role }}>Back to login</Link>
      </header>
      <main className="auth-security-body">
        <form className="auth-card auth-security-card" onSubmit={submit} noValidate>
          <div className="auth-card-header"><img src={auraLogo} alt="AURA Logo" className="auth-card-logo" /><h2>{title}</h2><p className="auth-card-sub">Account security preview</p></div>
          <p className="auth-security-notice">This is an interface preview. Email delivery, password recovery and email ownership verification are not enabled. Use sample information only.</p>
          {reset ? <>
            <div className="auth-field"><label htmlFor="preview-password">Sample new password</label><input id="preview-password" type="password" autoComplete="off" value={password} onChange={e => {setPassword(e.target.value); setMessage("");}} /></div>
            <div className="auth-field"><label htmlFor="preview-confirm">Confirm sample password</label><input id="preview-confirm" type="password" autoComplete="off" value={confirm} onChange={e => {setConfirm(e.target.value); setMessage("");}} /></div>
          </> : <div className="auth-field"><label htmlFor="preview-email">Sample email address</label><input id="preview-email" type="email" autoComplete="off" placeholder="you@example.com" value={email} onChange={e => {setEmail(e.target.value); setMessage("");}} /></div>}
          <button className="auth-btn" type="submit">{reset ? "Check sample passwords" : "Check email format"}</button>
          {message && <p role="status" className="auth-security-notice">{message}</p>}
          {!reset && !verify && <p className="auth-switch"><Link to="/login?security=reset" state={{ role }}>Preview reset password screen</Link></p>}
          <p className="auth-switch"><Link to={verify ? "/register" : "/login"} state={{ role }}>{verify ? "Back to registration" : "Back to login"}</Link></p>
        </form>
      </main>
    </div>
  );
}
