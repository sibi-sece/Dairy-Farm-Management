const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,32}$/;

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function validateAdminSetupInput(input) {
  const errors = {};

  if (!isPlainObject(input)) {
    return {
      errors: { form: "Enter the required Admin details." },
      values: null,
    };
  }

  const name = typeof input.name === "string" ? input.name.trim() : "";
  const email =
    typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const username =
    typeof input.username === "string"
      ? input.username.trim().toLowerCase()
      : "";
  const password = typeof input.password === "string" ? input.password : "";
  const confirmPassword =
    typeof input.confirmPassword === "string" ? input.confirmPassword : "";

  if (
    name.length < 2 ||
    name.length > 80 ||
    /[\u0000-\u001f\u007f]/.test(name)
  ) {
    errors.name = "Name must be between 2 and 80 characters.";
  }
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    errors.email = "Enter a valid email address.";
  }
  if (!USERNAME_PATTERN.test(username)) {
    errors.username =
      "Username must be 3–32 letters, numbers, dots, underscores, or hyphens.";
  }
  if (
    Buffer.byteLength(password, "utf8") < 12 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    errors.password = "Password must be 12–72 bytes long.";
  }
  if (password !== confirmPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }

  return {
    errors,
    values:
      Object.keys(errors).length === 0
        ? { name, email, username, password }
        : null,
  };
}

export function normalizeLoginInput(input) {
  if (!isPlainObject(input)) {
    return null;
  }

  const identifier =
    typeof input.identifier === "string"
      ? input.identifier.trim().toLowerCase()
      : "";
  const password = typeof input.password === "string" ? input.password : "";

  if (
    identifier.length === 0 ||
    identifier.length > 254 ||
    password.length === 0 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    return null;
  }

  return { identifier, password };
}
