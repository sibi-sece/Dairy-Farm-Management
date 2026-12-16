import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Brand from "../components/Brand.jsx";
import LanguageToggle from "../components/LanguageToggle.jsx";
import { useAuth } from "../context/useAuth.js";

function validateSetup(values) {
  const errors = {};
  if (
    values.name.trim().length < 2 ||
    values.name.trim().length > 80 ||
    [...values.name.trim()].some((character) => {
      const codePoint = character.charCodeAt(0);
      return codePoint <= 31 || codePoint === 127;
    })
  ) {
    errors.name = "Enter a name between 2 and 80 characters.";
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    errors.email = "Enter a valid email address.";
  }
  if (!/^[a-zA-Z0-9._-]{3,32}$/.test(values.username.trim())) {
    errors.username =
      "Use 3–32 letters, numbers, dots, underscores, or hyphens.";
  }
  if (
    new TextEncoder().encode(values.password).length < 12 ||
    new TextEncoder().encode(values.password).length > 72
  ) {
    errors.password = "Use a password between 12 and 72 bytes.";
  }
  if (values.password !== values.confirmPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }
  return errors;
}

export default function InitialAdminSetupPage() {
  const { setup } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState({
    name: "",
    email: "",
    username: "",
    password: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const updateField = (event) => {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validationErrors = validateSetup(values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      await setup(values);
      navigate("/", { replace: true });
    } catch (requestError) {
      setErrors({
        form:
          requestError.response?.data?.message ??
          "Unable to complete Admin setup. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <header className="auth-header">
        <Brand />
        <LanguageToggle />
      </header>
      <main className="auth-main">
        <section className="auth-card auth-card-wide" aria-labelledby="setup-title">
          <p className="auth-eyebrow">First-time setup</p>
          <h1 id="setup-title">Create the Admin account</h1>
          <p className="auth-description">
            This one-time setup is available only until the first Admin account
            is created.
          </p>
          <form className="auth-form" onSubmit={handleSubmit}>
            <label className="auth-field">
              <span>Name</span>
              <input
                autoComplete="name"
                maxLength={80}
                name="name"
                onChange={updateField}
                required
                value={values.name}
              />
              {errors.name && <span className="auth-field-error">{errors.name}</span>}
            </label>
            <label className="auth-field">
              <span>Email</span>
              <input
                autoComplete="email"
                maxLength={254}
                name="email"
                onChange={updateField}
                required
                type="email"
                value={values.email}
              />
              {errors.email && <span className="auth-field-error">{errors.email}</span>}
            </label>
            <label className="auth-field">
              <span>Username</span>
              <input
                autoComplete="username"
                maxLength={32}
                name="username"
                onChange={updateField}
                required
                value={values.username}
              />
              {errors.username && (
                <span className="auth-field-error">{errors.username}</span>
              )}
            </label>
            <label className="auth-field">
              <span>Password</span>
              <input
                autoComplete="new-password"
                maxLength={72}
                name="password"
                onChange={updateField}
                required
                type="password"
                value={values.password}
              />
              <span className="auth-field-hint">
                Use at least 12 UTF-8 bytes. Passwords are case-sensitive.
              </span>
              {errors.password && (
                <span className="auth-field-error">{errors.password}</span>
              )}
            </label>
            <label className="auth-field">
              <span>Confirm password</span>
              <input
                autoComplete="new-password"
                maxLength={72}
                name="confirmPassword"
                onChange={updateField}
                required
                type="password"
                value={values.confirmPassword}
              />
              {errors.confirmPassword && (
                <span className="auth-field-error">{errors.confirmPassword}</span>
              )}
            </label>
            {errors.form && (
              <p className="auth-error" role="alert">
                {errors.form}
              </p>
            )}
            <button
              className="auth-primary-button"
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting ? "Creating account…" : "Create Admin account"}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
