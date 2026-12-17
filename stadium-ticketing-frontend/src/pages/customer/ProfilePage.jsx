import { useEffect, useState } from "react";
import { CheckCircle2, KeyRound, Save, UserRound } from "lucide-react";
import ErrorState from "../../components/common/ErrorState.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import PageHeader from "../../components/common/PageHeader.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import {
  changeCustomerPassword,
  getCustomerAccount,
  updateCustomerProfile,
} from "../../services/account.js";

export default function ProfilePage() {
  const [account, setAccount] = useState(null);
  const [form, setForm] = useState({ fullName: "", email: "", phoneNumber: "" });
  const [passwordForm, setPasswordForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [profileError, setProfileError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const [profileSubmitting, setProfileSubmitting] = useState(false);
  const [passwordSubmitting, setPasswordSubmitting] = useState(false);
  const [attempt, setAttempt] = useState(0);
  usePageTitle("Profile");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getCustomerAccount({ signal: controller.signal })
      .then((response) => {
        if (!response || typeof response.email !== "string") throw new Error("The account service returned an unexpected response.");
        if (!controller.signal.aborted) {
          setAccount(response);
          setForm({
            fullName: response.fullName || "",
            email: response.email || "",
            phoneNumber: response.phoneNumber || "",
          });
        }
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function submitProfile(event) {
    event.preventDefault();
    setProfileError("");
    setProfileSuccess("");
    if (!form.fullName.trim() || !form.email.trim() || !form.phoneNumber.trim()) {
      setProfileError("Full name, email and phone number are required.");
      return;
    }
    setProfileSubmitting(true);
    try {
      const updated = await updateCustomerProfile({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phoneNumber: form.phoneNumber.trim(),
      });
      setAccount(updated);
      setForm({
        fullName: updated.fullName || "",
        email: updated.email || "",
        phoneNumber: updated.phoneNumber || "",
      });
      setProfileSuccess("Your profile was updated.");
    } catch (requestError) {
      setProfileError(requestError.message || "Your profile could not be updated.");
    } finally {
      setProfileSubmitting(false);
    }
  }

  async function submitPassword(event) {
    event.preventDefault();
    setPasswordError("");
    setPasswordSuccess("");
    if (!passwordForm.currentPassword) {
      setPasswordError("Enter your current password.");
      return;
    }
    if (passwordForm.newPassword.length < 8 || passwordForm.newPassword.length > 100) {
      setPasswordError("New password must contain between 8 and 100 characters.");
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError("The new passwords do not match.");
      return;
    }
    setPasswordSubmitting(true);
    try {
      await changeCustomerPassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setPasswordSuccess("Your password was changed.");
    } catch (requestError) {
      setPasswordError(requestError.message || "Your password could not be changed.");
    } finally {
      setPasswordSubmitting(false);
    }
  }

  if (loading) return <div className="customer-page-wrap"><LoadingSkeleton count={3} variant="detail" label="Loading your profile" /></div>;

  if (error) {
    return (
      <div className="customer-page-wrap">
        <PageHeader eyebrow="CUSTOMER ACCOUNT" title="Profile" description="Manage your customer account details." />
        <ErrorState title="We couldn't load your profile" message={error.message} onRetry={() => setAttempt((value) => value + 1)} />
      </div>
    );
  }

  return (
    <div className="customer-page-wrap profile-page">
      <PageHeader eyebrow="CUSTOMER ACCOUNT" title="Profile & security" description="Update only the customer-controlled details supported by the account API." />

      <div className="profile-layout">
        <section className="profile-panel">
          <div className="profile-panel__heading">
            <span><UserRound size={20} aria-hidden="true" /></span>
            <div><p className="customer-eyebrow">PERSONAL DETAILS</p><h2>Edit profile</h2></div>
          </div>
          <dl className="profile-readonly">
            <div><dt>Email</dt><dd>{account.email}</dd></div>
            <div><dt>Account status</dt><dd>{account.accountStatus || "Not supplied"}</dd></div>
            <div><dt>Staff role</dt><dd>{account.staffRole || "Customer"}</dd></div>
          </dl>
          <form onSubmit={submitProfile} className="profile-form">
            <label><span>Full name</span><input name="fullName" value={form.fullName} onChange={updateField} maxLength={150} autoComplete="name" required /></label>
            <label><span>Email</span><input name="email" type="email" value={form.email} onChange={updateField} maxLength={180} autoComplete="email" required /></label>
            <label><span>Phone number</span><input name="phoneNumber" value={form.phoneNumber} onChange={updateField} maxLength={20} autoComplete="tel" required /></label>
            {profileError && <p className="profile-message profile-message--error" role="alert">{profileError}</p>}
            {profileSuccess && <p className="profile-message profile-message--success" role="status"><CheckCircle2 size={16} /> {profileSuccess}</p>}
            <button className="customer-button customer-button--teal" type="submit" disabled={profileSubmitting}>
              <Save size={15} aria-hidden="true" /> {profileSubmitting ? "Saving..." : "Save changes"}
            </button>
          </form>
        </section>

        <section className="profile-panel">
          <div className="profile-panel__heading">
            <span><KeyRound size={20} aria-hidden="true" /></span>
            <div><p className="customer-eyebrow">SECURITY</p><h2>Change password</h2></div>
          </div>
          <form onSubmit={submitPassword} className="profile-form">
            <label><span>Current password</span><input type="password" value={passwordForm.currentPassword} onChange={(event) => setPasswordForm((current) => ({ ...current, currentPassword: event.target.value }))} autoComplete="current-password" required /></label>
            <label><span>New password</span><input type="password" value={passwordForm.newPassword} onChange={(event) => setPasswordForm((current) => ({ ...current, newPassword: event.target.value }))} autoComplete="new-password" minLength={8} maxLength={100} required /></label>
            <label><span>Confirm new password</span><input type="password" value={passwordForm.confirmPassword} onChange={(event) => setPasswordForm((current) => ({ ...current, confirmPassword: event.target.value }))} autoComplete="new-password" minLength={8} maxLength={100} required /></label>
            {passwordError && <p className="profile-message profile-message--error" role="alert">{passwordError}</p>}
            {passwordSuccess && <p className="profile-message profile-message--success" role="status"><CheckCircle2 size={16} /> {passwordSuccess}</p>}
            <button className="customer-button customer-button--navy" type="submit" disabled={passwordSubmitting}>
              <KeyRound size={15} aria-hidden="true" /> {passwordSubmitting ? "Updating..." : "Change password"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
