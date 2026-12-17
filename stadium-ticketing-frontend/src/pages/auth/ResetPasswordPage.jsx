import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import AuthMessage from "../../components/auth/AuthMessage.jsx";
import Button from "../../components/common/Button.jsx";
import AuthLayout from "../../layouts/AuthLayout.jsx";
import { resetPassword } from "../../services/auth.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { getAuthErrorMessage } from "../../utils/authErrors.js";

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const [token, setToken] = useState(searchParams.get("token") || "");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  usePageTitle("Choose a new password");

  useEffect(() => {
    setToken(searchParams.get("token") || "");
  }, [searchParams]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    const formData = new FormData(event.currentTarget);
    const submittedToken = token.trim();
    const newPassword = String(formData.get("newPassword"));
    const confirmation = String(formData.get("confirmPassword"));

    if (newPassword !== confirmation) {
      setError("The passwords do not match.");
      setIsSubmitting(false);
      return;
    }
    if (!submittedToken) {
      setError("Use the complete password-reset link sent to your email.");
      setIsSubmitting(false);
      return;
    }

    try {
      await resetPassword(submittedToken, newPassword);
      setIsSubmitted(true);
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError, "The reset link may have expired. Request a new one and try again."));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <div className="login-intro">
        <span className="login-intro__eyebrow">ACCOUNT RECOVERY</span>
        <h1>Choose a new password.</h1>
        <p>Choose a password between 8 and 72 characters.</p>
      </div>
      {isSubmitted ? (
        <div className="auth-result">
          <AuthMessage kind="success">Your password has been updated. You can now sign in.</AuthMessage>
          <Link className="auth-back-link" to="/login"><ArrowLeft size={16} /> Back to sign in</Link>
        </div>
      ) : (
        <form className="login-form login-form--compact" onSubmit={handleSubmit}>
          {!searchParams.get("token") && (
            <label className="form-field">
              <span>Reset token</span>
              <input
                className="form-field__plain-input"
                type="text"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                autoComplete="one-time-code"
                required
              />
            </label>
          )}
          <label className="form-field">
            <span>New password</span>
            <span className="input-wrap">
              <LockKeyhole size={18} aria-hidden="true" />
              <input
                type={passwordVisible ? "text" : "password"}
                name="newPassword"
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                placeholder="At least 8 characters"
                required
              />
              <button
                className="input-wrap__action"
                type="button"
                onClick={() => setPasswordVisible((visible) => !visible)}
                aria-label={passwordVisible ? "Hide password" : "Show password"}
              >
                {passwordVisible ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </span>
          </label>
          <label className="form-field">
            <span>Confirm new password</span>
            <span className="input-wrap">
              <LockKeyhole size={18} aria-hidden="true" />
              <input
                type="password"
                name="confirmPassword"
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                placeholder="Enter the password again"
                required
              />
            </span>
          </label>
          <AuthMessage kind="error">{error}</AuthMessage>
          <Button type="submit" className="login-form__submit" disabled={isSubmitting}>
            {isSubmitting ? "Updating password..." : "Update password"}
            {!isSubmitting && <ArrowRight size={17} aria-hidden="true" />}
          </Button>
        </form>
      )}
      {!isSubmitted && (
        <p className="auth-switch">
          <Link to="/forgot-password">Request a new reset link</Link>
        </p>
      )}
    </AuthLayout>
  );
}
