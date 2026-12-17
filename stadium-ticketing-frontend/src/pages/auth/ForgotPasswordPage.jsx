import { useState } from "react";
import { ArrowLeft, ArrowRight, Mail } from "lucide-react";
import { Link } from "react-router-dom";
import AuthMessage from "../../components/auth/AuthMessage.jsx";
import Button from "../../components/common/Button.jsx";
import AuthLayout from "../../layouts/AuthLayout.jsx";
import { requestPasswordReset } from "../../services/auth.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { getAuthErrorMessage } from "../../utils/authErrors.js";

export default function ForgotPasswordPage() {
  const [error, setError] = useState("");
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  usePageTitle("Reset your password");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    const formData = new FormData(event.currentTarget);

    try {
      await requestPasswordReset(String(formData.get("email")).trim());
      setIsSubmitted(true);
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError, "We couldn't submit your request. Please try again."));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <div className="login-intro">
        <span className="login-intro__eyebrow">ACCOUNT RECOVERY</span>
        <h1>Forgot your password?</h1>
        <p>Enter the email address linked to your account and we’ll send next steps if it’s registered.</p>
      </div>
      {isSubmitted ? (
        <div className="auth-result">
          <AuthMessage kind="success">
            If an active account uses that email, a secure password-reset link will be sent.
          </AuthMessage>
          <Link className="auth-back-link" to="/login"><ArrowLeft size={16} /> Back to sign in</Link>
        </div>
      ) : (
        <form className="login-form" onSubmit={handleSubmit}>
          <label className="form-field">
            <span>Email address</span>
            <span className="input-wrap">
              <Mail size={18} aria-hidden="true" />
              <input
                type="email"
                name="email"
                autoComplete="email"
                maxLength={180}
                placeholder="you@example.com"
                required
              />
            </span>
          </label>
          <AuthMessage kind="error">{error}</AuthMessage>
          <Button type="submit" className="login-form__submit" disabled={isSubmitting}>
            {isSubmitting ? "Sending request..." : "Send reset link"}
            {!isSubmitting && <ArrowRight size={17} aria-hidden="true" />}
          </Button>
        </form>
      )}
      {!isSubmitted && (
        <p className="auth-switch">
          Remembered it? <Link to="/login">Sign in</Link>
        </p>
      )}
    </AuthLayout>
  );
}
