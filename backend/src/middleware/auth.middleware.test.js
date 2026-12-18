import assert from "node:assert/strict";
import test from "node:test";
import {
  getSessionCookieOptions,
  isValidCsrfToken,
  readSessionCookie,
  SESSION_COOKIE_NAME,
} from "./auth.middleware.js";

test("validates CSRF tokens without accepting missing or different tokens", () => {
  assert.equal(isValidCsrfToken("safe-token", "safe-token"), true);
  assert.equal(isValidCsrfToken("safe-token", "different"), false);
  assert.equal(isValidCsrfToken("a".repeat(64), `😀${"a".repeat(62)}`), false);
  assert.equal(isValidCsrfToken("safe-token", undefined), false);
});

test("reads only the configured session cookie", () => {
  assert.equal(
    readSessionCookie({
      headers: {
        cookie: `other=value; ${SESSION_COOKIE_NAME}=opaque-token`,
      },
    }),
    "opaque-token",
  );
  assert.equal(readSessionCookie({ headers: { cookie: "other=value" } }), null);
});

test("uses secure cross-site cookies in production and strict cookies in development", () => {
  const originalEnvironment = process.env.NODE_ENV;

  try {
    process.env.NODE_ENV = "development";
    assert.deepEqual(getSessionCookieOptions(), {
      httpOnly: true,
      secure: false,
      sameSite: "strict",
      path: "/api",
    });

    process.env.NODE_ENV = "production";
    assert.deepEqual(getSessionCookieOptions(), {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      path: "/api",
    });
  } finally {
    if (originalEnvironment === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalEnvironment;
    }
  }
});
