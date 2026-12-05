export default function FormError({ error }) {
  if (!error) {
    return null;
  }

  return (
    <div
      className="alert error full"
      role="alert"
    >
      {error}
    </div>
  );
}
