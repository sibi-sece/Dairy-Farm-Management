import "dotenv/config";
import assert from "node:assert/strict";
import { once } from "node:events";
import mongoose from "mongoose";
import test from "node:test";
import app from "../src/app.js";
import Admin from "../src/models/Admin.js";
import AuthSession from "../src/models/AuthSession.js";
import { hashSessionToken, SESSION_COOKIE_NAME } from "../src/middleware/auth.middleware.js";

const testMongoUri = process.env.AUTH_TEST_MONGODB_URI;
const frontendOrigin = "http://127.0.0.1:5173";
const productionFrontendOrigin =
  "https://dairy-farm-management-orpin.vercel.app";

function assertDedicatedTestDatabase(uri) {
  const databaseName = decodeURIComponent(new URL(uri).pathname.slice(1));
  if (!/(?:^|[-_])(?:auth[-_]?test|test)(?:$|[-_])/i.test(databaseName)) {
    throw new Error("AUTH_TEST_MONGODB_URI must use a dedicated test database name.");
  }

  if (process.env.MONGODB_URI) {
    const applicationUrl = new URL(process.env.MONGODB_URI);
    const testUrl = new URL(uri);
    const applicationDatabase = decodeURIComponent(applicationUrl.pathname.slice(1));
    if (
      applicationUrl.hostname === testUrl.hostname &&
      applicationDatabase === databaseName
    ) {
      throw new Error(
        "AUTH_TEST_MONGODB_URI must not point to the application database.",
      );
    }
  }
}

test(
  "admin setup, login, protected APIs, session expiry, logout and CORS",
  {
    skip:
      !testMongoUri &&
      "Set AUTH_TEST_MONGODB_URI to an isolated MongoDB test database.",
  },
  async () => {
    assertDedicatedTestDatabase(testMongoUri);
    process.env.NODE_ENV = "test";
    await mongoose.connect(testMongoUri);
    await Promise.all([Admin.deleteMany({}), AuthSession.deleteMany({})]);

    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;

    async function request(
      path,
      {
        method = "GET",
        cookie,
        csrf,
        body,
        origin = frontendOrigin,
        headers = {},
      } = {},
    ) {
      const requestHeaders = { Origin: origin, ...headers };
      if (body !== undefined) {
        requestHeaders["Content-Type"] = "application/json";
      }
      if (cookie) {
        requestHeaders.Cookie = cookie;
      }
      if (csrf) {
        requestHeaders["X-CSRF-Token"] = csrf;
      }

      return fetch(`${baseUrl}${path}`, {
        method,
        headers: requestHeaders,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    }

    function sessionCookie(response) {
      const setCookie = response.headers.get("set-cookie");
      assert.ok(setCookie);
      assert.match(setCookie, new RegExp(`^${SESSION_COOKIE_NAME}=`));
      assert.match(setCookie, /HttpOnly/i);
      assert.match(setCookie, /Path=\/api/i);
      assert.match(setCookie, /Expires=/i);
      assert.match(setCookie, /SameSite=Strict/i);
      assert.doesNotMatch(setCookie, /Secure/i);
      return setCookie.split(";", 1)[0];
    }

    try {
      const initialState = await request("/api/auth/session");
      assert.equal(initialState.headers.get("cache-control"), "no-store");
      assert.equal(initialState.headers.get("set-cookie"), null);
      assert.deepEqual(await initialState.json(), {
        authenticated: false,
        setupRequired: true,
      });

      const unauthenticated = await request("/api/cows");
      assert.equal(unauthenticated.status, 401);
      assert.equal(unauthenticated.headers.get("set-cookie"), null);

      const preflight = await fetch(`${baseUrl}/api/auth/login`, {
        method: "OPTIONS",
        headers: {
          Origin: frontendOrigin,
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "content-type,x-csrf-token",
        },
      });
      assert.equal(preflight.status, 204);
      assert.equal(
        preflight.headers.get("access-control-allow-origin"),
        frontendOrigin,
      );
      assert.equal(
        preflight.headers.get("access-control-allow-credentials"),
        "true",
      );

      const productionPreflight = await fetch(`${baseUrl}/api/auth/login`, {
        method: "OPTIONS",
        headers: {
          Origin: productionFrontendOrigin,
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "content-type",
        },
      });
      assert.equal(productionPreflight.status, 204);
      assert.equal(
        productionPreflight.headers.get("access-control-allow-origin"),
        productionFrontendOrigin,
      );
      assert.equal(
        productionPreflight.headers.get("access-control-allow-credentials"),
        "true",
      );

      const badOrigin = await request("/api/auth/setup", {
        method: "POST",
        origin: "https://untrusted.example",
        body: {},
      });
      assert.equal(badOrigin.status, 403);

      const invalidSetup = await request("/api/auth/setup", {
        method: "POST",
        body: {},
      });
      assert.equal(invalidSetup.status, 400);

      const setupPayload = {
        name: "Farm Admin",
        email: "admin@example.com",
        username: "farm-admin",
        password: "Secure password 123!",
        confirmPassword: "Secure password 123!",
      };
      const simultaneousSetups = await Promise.all([
        request("/api/auth/setup", { method: "POST", body: setupPayload }),
        request("/api/auth/setup", { method: "POST", body: setupPayload }),
      ]);
      assert.deepEqual(
        simultaneousSetups.map((response) => response.status).sort(),
        [201, 409],
      );
      const setup = simultaneousSetups.find(
        (response) => response.status === 201,
      );
      const setupBody = await setup.json();
      assert.equal(setupBody.user.username, "farm-admin");
      assert.equal("passwordHash" in setupBody.user, false);
      const savedAdmin = await Admin.findById("primary-admin").select(
        "+passwordHash",
      );
      assert.match(savedAdmin.passwordHash, /^\$2[aby]\$/);
      assert.notEqual(savedAdmin.passwordHash, "Secure password 123!");
      const setupCookie = sessionCookie(setup);

      const secondSetup = await request("/api/auth/setup", {
        method: "POST",
        body: {
          name: "Second Admin",
          email: "second@example.com",
          username: "second-admin",
          password: "Secure password 456!",
          confirmPassword: "Secure password 456!",
        },
      });
      assert.equal(secondSetup.status, 409);

      const restored = await request("/api/auth/session", { cookie: setupCookie });
      assert.equal(restored.headers.get("set-cookie"), null);
      const restoredBody = await restored.json();
      assert.equal(restoredBody.authenticated, true);
      assert.equal(restoredBody.csrfToken, setupBody.csrfToken);

      const invalidPassword = await request("/api/auth/login", {
        method: "POST",
        body: { identifier: "admin@example.com", password: "Wrong password 123!" },
      });
      const invalidUsername = await request("/api/auth/login", {
        method: "POST",
        body: { identifier: "unknown-admin", password: "Secure password 123!" },
      });
      assert.equal(invalidPassword.status, 401);
      assert.equal(invalidUsername.status, 401);
      assert.equal(
        (await invalidPassword.json()).message,
        (await invalidUsername.json()).message,
      );

      const login = await request("/api/auth/login", {
        method: "POST",
        body: { identifier: "FARM-ADMIN", password: "Secure password 123!" },
      });
      assert.equal(login.status, 200);
      assert.equal(
        login.headers.get("access-control-allow-origin"),
        frontendOrigin,
      );
      assert.equal(
        login.headers.get("access-control-allow-credentials"),
        "true",
      );
      const loginBody = await login.json();
      const loginCookie = sessionCookie(login);

      const emailLogin = await request("/api/auth/login", {
        method: "POST",
        body: {
          identifier: "ADMIN@EXAMPLE.COM",
          password: "Secure password 123!",
        },
      });
      assert.equal(emailLogin.status, 200);

      const businessEndpoints = [
        "/api/cows",
        "/api/semen-colour-mappings",
        "/api/goat-count",
        "/api/milk",
        "/api/cow-expenses",
        "/api/goat-income",
        "/api/goat-expenses",
        "/api/finance/summary",
        "/api/finance/trends",
      ];
      for (const endpoint of businessEndpoints) {
        const response = await request(endpoint, { cookie: loginCookie });
        assert.equal(
          response.status,
          200,
          `${endpoint} should remain available to Admin`,
        );
        assert.equal(response.headers.get("set-cookie"), null);
      }

      const protectedFinance = await request("/api/finance/summary");
      assert.equal(protectedFinance.status, 401);

      const missingCsrf = await request("/api/milk", {
        method: "POST",
        cookie: loginCookie,
        body: {},
      });
      assert.equal(missingCsrf.status, 403);

      const authorizedWrite = await request("/api/milk", {
        method: "POST",
        cookie: loginCookie,
        csrf: loginBody.csrfToken,
        body: {},
      });
      assert.equal(authorizedWrite.status, 400);

      const expiredToken = "expired-session-token";
      await AuthSession.create({
        tokenHash: hashSessionToken(expiredToken),
        adminId: "primary-admin",
        csrfToken: "expired-csrf-token",
        expiresAt: new Date(Date.now() - 60_000),
      });
      const expiredRequest = await request("/api/cows", {
        cookie: `${SESSION_COOKIE_NAME}=${expiredToken}`,
      });
      assert.equal(expiredRequest.status, 401);
      assert.match(expiredRequest.headers.get("set-cookie"), /Expires=/i);

      const expiredSession = await request("/api/auth/session", {
        cookie: `${SESSION_COOKIE_NAME}=${expiredToken}`,
      });
      assert.match(expiredSession.headers.get("set-cookie"), /Expires=/i);
      assert.equal((await expiredSession.json()).authenticated, false);

      const logout = await request("/api/auth/logout", {
        method: "POST",
        cookie: loginCookie,
        csrf: loginBody.csrfToken,
      });
      assert.equal(logout.status, 204);
      assert.match(logout.headers.get("set-cookie"), /Expires=/i);
      const afterLogout = await request("/api/cows", { cookie: loginCookie });
      assert.equal(afterLogout.status, 401);
      const sessionAfterLogout = await request("/api/auth/session", {
        cookie: loginCookie,
      });
      assert.equal((await sessionAfterLogout.json()).authenticated, false);

      for (let attempt = 0; attempt < 8; attempt += 1) {
        const rejectedLogin = await request("/api/auth/login", {
          method: "POST",
          body: {
            identifier: "farm-admin",
            password: "Wrong password 123!",
          },
        });
        assert.equal(rejectedLogin.status, 401);
      }
      const rateLimited = await request("/api/auth/login", {
        method: "POST",
        body: {
          identifier: "farm-admin",
          password: "Wrong password 123!",
        },
      });
      assert.equal(rateLimited.status, 429);
    } finally {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
      await Promise.all([Admin.deleteMany({}), AuthSession.deleteMany({})]);
      await mongoose.disconnect();
    }
  },
);
