import { useState } from "react";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, Phone, UserRound } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import AuthMessage from "../../components/auth/AuthMessage.jsx";
import Button from "../../components/common/Button.jsx";
import AuthLayout from "../../layouts/AuthLayout.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { getAuthErrorMessage } from "../../utils/authErrors.js";

export default function RegisterPage() {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { signUp } = useAuth();
  const navigate = useNavigate();
  usePageTitle("Create an account");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    const formData = new FormData(event.currentTarget);

    try {
      await signUp({
        fullName: String(formData.get("fullName")).trim(),
        email: String(formData.get("email")).trim(),
        phoneNumber: String(formData.get("phoneNumber")).trim(),
        password: String(formData.get("password")),
      });
      navigate("/customer", { replace: true });
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError, "We couldn't create your account. Please try again."));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <div className="login-intro">
        <span className="login-intro__eyebrow">JOIN THE CROWD</span>
        <h1>Make match day yours.</h1>
        <p>Create an account to keep your tickets and match plans together.</p>
      </div>

      <form className="login-form login-form--compact" onSubmit={handleSubmit}>
        <label className="form-field">
          <span>Full name</span>
          <span className="input-wrap">
            <UserRound size={18} aria-hidden="true" />
            <input
              type="text"
              name="fullName"
              autoComplete="name"
              maxLength={150}
              placeholder="Your full name"
              required
            />
          </span>
        </label>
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
        <label className="form-field">
          <span>Phone number</span>
          <span className="input-wrap">
            <Phone size={18} aria-hidden="true" />
            <input
              type="tel"
              name="phoneNumber"
              autoComplete="tel"
              pattern="\+?[0-9]{9,20}"
              title="Enter 9 to 20 digits, with an optional leading plus sign."
              placeholder="+254700000000"
              required
            />
          </span>
        </label>
        <label className="form-field">
          <span>Password</span>
          <span className="input-wrap">
            <LockKeyhole size={18} aria-hidden="true" />
            <input
              type={passwordVisible ? "text" : "password"}
              name="password"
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
        <AuthMessage kind="error">{error}</AuthMessage>
        <Button type="submit" className="login-form__submit" disabled={isSubmitting}>
          {isSubmitting ? "Creating account..." : "Create account"}
          {!isSubmitting && <ArrowRight size={17} aria-hidden="true" />}
        </Button>
      </form>
      <p className="auth-switch">
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </AuthLayout>
  );
}
