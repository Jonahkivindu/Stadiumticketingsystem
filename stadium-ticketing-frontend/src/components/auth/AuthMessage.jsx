export default function AuthMessage({ kind, children }) {
  if (!children) return null;

  return (
    <p
      className={`auth-form__message auth-form__message--${kind}`}
      role={kind === "error" ? "alert" : "status"}
    >
      {children}
    </p>
  );
}
