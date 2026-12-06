import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { registerStudent } from "../../services/authService";

import auraLogo from "../../assets/aura.png";
import auraV2Logo from "../../assets/aura_v2.png";
import anaLogo from "../../assets/ana.png";

import "./Auth.css";
import "./AccountSecurityPreview.css";
import PasswordInput from "./PasswordInput";
import AccountType from "./AccountType";

const initialForm = {
  adviserCode: "",
  fullName: "",
  studentId: "",
  email: "",
  course: "",
  password: "",
  confirmPassword: "",
};

export default function Register() {
  const navigate = useNavigate();
  const location = useLocation();
  const [role, setRole] = useState(location.state?.role || "student");
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const validate = () => {
    const e = {};

    if (role === "adviser" && !form.adviserCode.trim())
      e.adviserCode = "Instructor registration code is required.";

    if (!form.fullName.trim())
      e.fullName = "Full name is required.";

    if (!form.studentId.trim())
      e.studentId = role === "adviser" ? "Instructor ID Number is required." : "ID Number is required.";

    if (!/^\S+@\S+\.\S+$/.test(form.email))
      e.email = "Enter a valid email.";

    if (!form.course.trim())
      e.course = "Course/program is required.";

    if (form.password.length < 8)
      e.password = "At least 8 characters.";

    if (form.password !== form.confirmPassword)
      e.confirmPassword = "Passwords do not match.";

    return e;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (submitting) return;

    setServerError("");

    const found = validate();

    if (Object.keys(found).length) {
      setErrors(found);
      return;
    }

    setSubmitting(true);

    try {
      const { confirmPassword, ...data } = form;

      await registerStudent({
        ...data,
        role,
        adviserCode:
          role === "adviser" ? data.adviserCode : undefined,
      });

      navigate("/login", {
        replace: true,
        state: { registered: true, role },
      });
    } catch (err) {
      setServerError(
        err.message || "Registration failed. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const renderField = (
    name,
    label,
    type = "text",
    placeholder = ""
  ) => (
    <div className="auth-field" key={name}>
      <label htmlFor={name}>{label}</label>

      {type === "password" ? <PasswordInput id={name} name={name} value={form[name]} placeholder={placeholder} onChange={handleChange} className={errors[name] ? "invalid" : ""} /> : <input
        id={name}
        name={name}
        type={type}
        value={form[name]}
        placeholder={placeholder}
        onChange={handleChange}
        className={errors[name] ? "invalid" : ""}
      />}

      {errors[name] && (
        <span className="auth-error">{errors[name]}</span>
      )}
    </div>
  );

  return (
    <div className="auth-layout">
      <header className="auth-header">
        <div className="auth-header-brand">
          <img
            src={anaLogo}
            alt="ANA Logo"
            className="auth-header-logo"
          />

          <span className="auth-header-title">
            AURA Platform
          </span>
        </div>

        <div className="auth-header-nav">
          <a href="#about" className="nav-link">
            About
          </a>

          <a href="#help" className="nav-link">
            Help
          </a>

          <span className="status-badge">
            <span className="status-dot"></span>
            System Operational
          </span>
        </div>
      </header>

      <main className="auth-body">
        <section className="auth-hero-left">
          <img
            src={auraV2Logo}
            alt="AURA Logo"
            className="hero-brand-logo-large"
          />

          <h2 className="hero-tagline">
            Keep track of feedback. Know what to do next.
          </h2>

          <h1 className="hero-title">
            Actionable Feedback &amp; Revision Tracking
          </h1>

          <p className="hero-subtitle">
            A centralized platform for managing academic project
            feedback, converting instructor comments into
            actionable tasks, and tracking revision progress.
          </p>

          <div className="features-grid">
            <div className="feature-card">
              <div className="feature-icon icon-blue">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M9 11l3 3L22 4" />
                  <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                </svg>
              </div>

              <div className="feature-text">
                <h3>Actionable Tasks</h3>
                <p>
                  Convert feedback comments directly into clear
                  revision tasks.
                </p>
              </div>
            </div>

            <div className="feature-card">
              <div className="feature-icon icon-green">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
                </svg>
              </div>

              <div className="feature-text">
                <h3>Revision Tracking</h3>
                <p>
                  Monitor submission updates and task completion
                  in real-time.
                </p>
              </div>
            </div>

            <div className="feature-card">
              <div className="feature-icon icon-purple">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              </div>

              <div className="feature-text">
                <h3>Instructor Reviews</h3>
                <p>
                  Stay aligned with evaluator expectations and
                  rubric criteria.
                </p>
              </div>
            </div>

            <div className="feature-card">
              <div className="feature-icon icon-amber">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <line x1="18" y1="20" x2="18" y2="10" />
                  <line x1="12" y1="20" x2="12" y2="4" />
                  <line x1="6" y1="20" x2="6" y2="14" />
                </svg>
              </div>

              <div className="feature-text">
                <h3>Progress Analytics</h3>
                <p>
                  Track project quality score growth across
                  iterations.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="auth-hero-right">
          <form
            className="auth-card"
            onSubmit={handleSubmit}
            noValidate
          >
            <div className="auth-card-header">
              <img
                src={auraLogo}
                alt="AURA Logo"
                className="auth-card-logo"
              />

              <h2>
                {role === "adviser"
                  ? "Instructor Registration"
                  : "Student Registration"}
              </h2>

              <p className="auth-card-sub">
                Create your account to get started
              </p>
            </div>

            {serverError && (
              <div className="auth-alert error">
                {serverError}
              </div>
            )}

            <AccountType
              role={role}
              onChange={(value) => {
                setRole(value);
                setErrors({});
                setServerError("");
              }}
              disabled={submitting}
            />

            {role === "adviser" && (
              <>
                {renderField(
                  "adviserCode",
                  "Instructor registration code",
                  "password"
                )}

                <p className="auth-card-sub">
                  Request this code from the AURA administrator.
                  Project invitations are separate.
                </p>
              </>
            )}

            {renderField(
              "fullName",
              "Full Name",
              "text",
              "Juan Dela Cruz"
            )}

            {renderField(
              "studentId",
              role === "adviser"
                ? "Instructor ID Number"
                : "ID Number",
              "text",
              role === "adviser"
                ? "Faculty ID"
                : "2023-00001"
            )}

            {renderField(
              "email",
              "Email",
              "email",
              "you@school.edu.ph"
            )}

            {renderField(
              "course",
              role === "adviser"
                ? "Department"
                : "Course / Program",
              "text",
              "BSIT"
            )}

            {renderField(
              "password",
              "Password",
              "password"
            )}

            {renderField(
              "confirmPassword",
              "Confirm Password",
              "password"
            )}

            <button
              type="submit"
              className="auth-btn"
              disabled={submitting}
            >
              {submitting
                ? "Creating account..."
                : "Create Account"}
            </button>

            <p className="auth-security-link"><Link to="/login?security=verify" state={{ role }}>How email verification works</Link></p>

            <p className="auth-switch">
              Already have an account?{" "}
              <Link to="/login" state={{ role }}>
                Log in
              </Link>
            </p>
          </form>
        </section>
      </main>
    </div>
  );
}

