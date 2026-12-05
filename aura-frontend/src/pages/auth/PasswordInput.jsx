import { useState } from "react";
export default function PasswordInput(props) {
  const [visible, setVisible] = useState(false);
  return <div className="auth-password-wrap">
    <input {...props} type={visible ? "text" : "password"} />
    <button type="button" className="auth-password-toggle" aria-label={`${visible ? "Hide" : "Show"} ${props.id === "confirmPassword" ? "confirm password" : "password"}`} aria-pressed={visible} onClick={() => setVisible(v => !v)}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>{visible && <path d="M3 3l18 18"/>}</svg>
    </button>
  </div>;
}
