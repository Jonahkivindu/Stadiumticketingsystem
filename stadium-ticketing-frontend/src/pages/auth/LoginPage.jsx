import { useState } from "react";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AuthLayout from "../../layouts/AuthLayout.jsx";
import Button from "../../components/common/Button.jsx";
import AuthMessage from "../../components/auth/AuthMessage.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { getAuthErrorMessage } from "../../utils/authErrors.js";

export default function LoginPage() {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { signIn } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  usePageTitle("Sign in");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    const formData = new FormData(event.currentTarget);
    try {
      const signedInUser = await signIn({
        email: String(formData.get("email")).trim(),
        password: String(formData.get("password")),
      });
      const roles = Array.isArray(signedInUser.roles) ? signedInUser.roles : [];
      const isStaff = roles.some((role) => role !== "CUSTOMER");
      if (roles.includes("GATE_ATTENDANT")) {
        navigate(location.state?.from?.startsWith("/gate") ? location.state.from : "/gate", { replace: true });
        return;
      }
      if (isStaff) {
        navigate(location.state?.from?.startsWith("/admin") ? location.state.from : "/admin", { replace: true });
        return;
      }
      const returnPath =
        typeof location.state?.from === "string" && location.state.from.startsWith("/")
          ? location.state.from
          : "/customer";
      navigate(returnPath, { replace: true });
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError, "We couldn't sign you in. Please try again."));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <div className="login-intro">
        <span className="login-intro__eyebrow">WELCOME BACK</span>
        <h1>Your next match day awaits.</h1>
        <p>Sign in to manage your tickets, reservations and match-day plans.</p>
      </div>

      <form className="login-form" onSubmit={handleSubmit}>
        <label className="form-field">
          <span>Email address</span>
          <span className="input-wrap">
            <Mail size={18} aria-hidden="true" />
            <input type="email" name="email" autoComplete="email" placeholder="you@example.com" required />
          </span>
        </label>
        <label className="form-field">
          <span>Password</span>
          <span className="input-wrap">
            <LockKeyhole size={18} aria-hidden="true" />
            <input
              type={passwordVisible ? "text" : "password"}
              name="password"
              autoComplete="current-password"
              placeholder="Enter your password"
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
        <div className="login-form__options">
          <Link to="/forgot-password">Forgot password?</Link>
        </div>
        <AuthMessage kind="error">{error}</AuthMessage>
        <Button type="submit" className="login-form__submit" disabled={isSubmitting}>
          {isSubmitting ? "Signing in..." : "Sign in"}
          {!isSubmitting && <ArrowRight size={17} aria-hidden="true" />}
        </Button>
      </form>
      <p className="auth-switch">
        New to match day? <Link to="/register">Create an account</Link>
      </p>
    </AuthLayout>
  );
}
