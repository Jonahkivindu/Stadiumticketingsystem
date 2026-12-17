const authMessages = {
  INVALID_CREDENTIALS: "The email or password is incorrect. Check your details and try again.",
  LOGIN_RATE_LIMITED: "There have been too many sign-in attempts. Please wait before trying again.",
  EMAIL_ALREADY_EXISTS: "An account already uses this email address.",
  PHONE_NUMBER_ALREADY_EXISTS: "An account already uses this phone number.",
  INVALID_REFRESH_TOKEN: "Your session has expired. Please sign in again.",
};

export function getAuthErrorMessage(error, fallback) {
  const code = error?.code || error?.message;
  if (authMessages[code]) return authMessages[code];

  const fieldErrors = error?.details?.errors;
  if (fieldErrors && typeof fieldErrors === "object") {
    const [field, message] = Object.entries(fieldErrors)[0] || [];
    if (field && typeof message === "string") {
      const fieldLabel = field.replace(/([A-Z])/g, " $1").toLowerCase();
      return `${fieldLabel}: ${message}`;
    }
  }

  if (error?.status === 422) return "Some of the information needs attention. Please review the form.";
  return error?.message || fallback;
}
