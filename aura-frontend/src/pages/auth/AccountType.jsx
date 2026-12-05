export default function AccountType({ role, onChange, disabled }) {
  return <fieldset className="account-type" disabled={disabled}>
    <legend>Account type</legend>
    <div className="account-type-options">
      {[["student", "Student", "Manage projects"], ["adviser", "Instructor", "Review academic work"]].map(([value, label, description]) => (
        <label key={value} className={role === value ? "selected" : ""}>
          <input type="radio" name="accountType" value={value} checked={role === value} onChange={() => onChange(value)} />
          <span><strong>{label}</strong><small>{description}</small></span>
        </label>
      ))}
    </div>
  </fieldset>;
}
