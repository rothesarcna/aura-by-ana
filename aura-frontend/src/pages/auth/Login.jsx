import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

// Bundled static asset imports
import auraLogo from "../../assets/aura.png";
import auraV2Logo from "../../assets/aura_v2.png";
import anaLogo from "../../assets/ana.png";

import "./Auth.css";
import PasswordInput from "./PasswordInput";
import AccountType from "./AccountType";
import AccountSecurityPreview from "./AccountSecurityPreview";

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const [role, setRole] = useState(location.state?.role || "student");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (submitting) return;

    setError("");

    if (!identifier.trim() || !password) {
      return setError("Please fill in all fields.");
    }

    setSubmitting(true);

    try {
      await login(identifier, password, role);

      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err.message || "Invalid credentials.");
    } finally {
      setSubmitting(false);
    }
  };

const { login } = useAuth();
const [submitting, setSubmitting] = useState(false);

  const securityView = new URLSearchParams(location.search).get("security");
  if (["forgot", "reset", "verify"].includes(securityView)) {
    return <AccountSecurityPreview key={securityView} view={securityView} role={role} />;
  }

  return (
    <div className="auth-layout">
      {/* Top Navigation Header */}
      <header className="auth-header">
        <div className="auth-header-brand">
          <img src={anaLogo} alt="ANA Logo" className="auth-header-logo" />
          <span className="auth-header-title">AURA Platform</span>
        </div>
        <div className="auth-header-nav">
          <a href="#about" className="nav-link">About</a>
          <a href="#help" className="nav-link">Help</a>
          <span className="status-badge">
            <span className="status-dot"></span> System Operational
          </span>
        </div>
      </header>

      {/* Main Split Content */}
      <main className="auth-body">
        {/* Left Hero Section */}
        <section className="auth-hero-left">
          <img src={auraV2Logo} alt="AURA Logo" className="hero-brand-logo-large" />

          <h2 className="hero-tagline">
            Keep track of feedback. Know what to do next.
          </h2>

          <h1 className="hero-title">
            Actionable Feedback &amp; Revision Tracking
          </h1>

          <p className="hero-subtitle">
            A centralized platform for managing academic project feedback, converting instructor comments into actionable tasks, and tracking revision progress.
          </p>

          <div className="features-grid">
            <div className="feature-card">
              <div className="feature-icon icon-blue">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 11l3 3L22 4" />
                  <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                </svg>
              </div>
              <div className="feature-text">
                <h3>Actionable Tasks</h3>
                <p>Convert feedback comments directly into clear revision tasks.</p>
              </div>
            </div>

            <div className="feature-card">
              <div className="feature-icon icon-green">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
                </svg>
              </div>
              <div className="feature-text">
                <h3>Revision Tracking</h3>
                <p>Monitor submission updates and task completion in real-time.</p>
              </div>
            </div>

            <div className="feature-card">
              <div className="feature-icon icon-purple">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              </div>
              <div className="feature-text">
                <h3>Instructor Reviews</h3>
                <p>Stay aligned with evaluator expectations and rubric criteria.</p>
              </div>
            </div>

            <div className="feature-card">
              <div className="feature-icon icon-amber">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="20" x2="18" y2="10" />
                  <line x1="12" y1="20" x2="12" y2="4" />
                  <line x1="6" y1="20" x2="6" y2="14" />
                </svg>
              </div>
              <div className="feature-text">
                <h3>Progress Analytics</h3>
                <p>Track project quality score growth across iterations.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Right Auth Card Section */}
        <section className="auth-hero-right">
          <form className="auth-card" onSubmit={handleSubmit} noValidate>
            <div className="auth-card-header">
              <img src={auraLogo} alt="AURA Logo" className="auth-card-logo" />
              <h2>Welcome back</h2>
              <p className="auth-card-sub">Sign in to continue to your account</p>
            </div>

            {location.state?.registered && (
              <div className="auth-alert success">
                Account created! You can now log in.
              </div>
            )}
            {error && <div className="auth-alert error">{error}</div>}

            <AccountType role={role} onChange={(value) => { setRole(value); setError(""); }} disabled={submitting} />
            <div className="auth-field">
              <label htmlFor="identifier">{role === "adviser" ? "Email or Instructor ID" : "Email or Student ID"}</label>
              <input
                id="identifier"
                placeholder={role === "adviser" ? "Enter your email or instructor ID" : "Enter your email or student ID"}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
              />
            </div>

            <div className="auth-field">
              <label htmlFor="password">Password</label>
              <PasswordInput
                id="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <p className="auth-security-link"><Link to="/login?security=forgot" state={{ role }}>Forgot password?</Link></p>

            <button
              type="submit"
              className="auth-btn"
              disabled={submitting}
            >
              {submitting ? "Signing in..." : "Log In"}
            </button>

            <p className="auth-switch">
              No account yet? <Link to="/register" state={{ role }}>Register</Link>
            </p>
          </form>
        </section>
      </main>
    </div>
  );
}
