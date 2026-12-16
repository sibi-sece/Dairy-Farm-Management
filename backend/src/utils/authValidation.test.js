import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeLoginInput,
  validateAdminSetupInput,
} from "./authValidation.js";

test("normalizes valid initial Admin details without changing the password", () => {
  const { errors, values } = validateAdminSetupInput({
    name: "  Farm Admin ",
    email: " ADMIN@EXAMPLE.COM ",
    username: "Farm.Admin",
    password: "A secure password 123",
    confirmPassword: "A secure password 123",
  });

  assert.deepEqual(errors, {});
  assert.deepEqual(values, {
    name: "Farm Admin",
    email: "admin@example.com",
    username: "farm.admin",
    password: "A secure password 123",
  });
});

test("rejects invalid setup fields and mismatched passwords", () => {
  const { errors, values } = validateAdminSetupInput({
    name: "A\n",
    email: "not-an-email",
    username: "x",
    password: "short",
    confirmPassword: "different",
  });

  assert.equal(values, null);
  assert.ok(errors.name);
  assert.ok(errors.email);
  assert.ok(errors.username);
  assert.ok(errors.password);
  assert.ok(errors.confirmPassword);
});

test("rejects non-object setup payloads", () => {
  assert.deepEqual(validateAdminSetupInput(null), {
    errors: { form: "Enter the required Admin details." },
    values: null,
  });
});

test("normalizes login identifiers and rejects malformed credentials", () => {
  assert.deepEqual(
    normalizeLoginInput({ identifier: " Farm.Admin ", password: "CaseSensitive" }),
    { identifier: "farm.admin", password: "CaseSensitive" },
  );
  assert.equal(normalizeLoginInput({ identifier: "", password: "secret" }), null);
  assert.equal(normalizeLoginInput({ identifier: "admin", password: "x".repeat(73) }), null);
});
