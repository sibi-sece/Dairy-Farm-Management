import "dotenv/config";
import assert from "node:assert/strict";
import { once } from "node:events";
import mongoose from "mongoose";
import test from "node:test";
import app from "../src/app.js";
import Admin from "../src/models/Admin.js";
import AuthSession from "../src/models/AuthSession.js";
import Cow from "../src/models/Cow.js";
import CowExpense from "../src/models/CowExpense.js";
import Insemination from "../src/models/Insemination.js";
import { SESSION_COOKIE_NAME } from "../src/middleware/auth.middleware.js";

const testMongoUri = process.env.COW_TEST_MONGODB_URI;
const frontendOrigin = "http://127.0.0.1:5173";

function assertDedicatedTestDatabase(uri) {
  const databaseName = decodeURIComponent(new URL(uri).pathname.slice(1));
  if (!/(?:^|[-_])cow[-_]?deletion[-_]?test(?:$|[-_])/i.test(databaseName)) {
    throw new Error(
      "COW_TEST_MONGODB_URI must use a dedicated cow-deletion-test database name.",
    );
  }

  if (process.env.MONGODB_URI) {
    const applicationUrl = new URL(process.env.MONGODB_URI);
    const testUrl = new URL(uri);
    const applicationDatabase = decodeURIComponent(
      applicationUrl.pathname.slice(1),
    );
    if (
      applicationUrl.hostname === testUrl.hostname &&
      applicationDatabase === databaseName
    ) {
      throw new Error(
        "COW_TEST_MONGODB_URI must not point to the application database.",
      );
    }
  }
}

test(
  "cow deletion preserves purchase history and detaches related records",
  {
    skip:
      !testMongoUri &&
      "Set COW_TEST_MONGODB_URI to an isolated MongoDB test database.",
  },
  async () => {
    assertDedicatedTestDatabase(testMongoUri);
    process.env.NODE_ENV = "test";
    await mongoose.connect(testMongoUri);

    const cowIds = [];
    const expenseIds = [];
    const inseminationIds = [];
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;

    async function request(path, { method = "GET", cookie, csrf, body } = {}) {
      const headers = { Origin: frontendOrigin };
      if (body !== undefined) {
        headers["Content-Type"] = "application/json";
      }
      if (cookie) {
        headers.Cookie = cookie;
      }
      if (csrf) {
        headers["X-CSRF-Token"] = csrf;
      }

      return fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    }

    try {
      const setup = await request("/api/auth/setup", {
        method: "POST",
        body: {
          name: "Cow Deletion Test Admin",
          email: "cow-deletion-test@example.com",
          username: "cow-deletion-test-admin",
          password: "Test password 123!",
          confirmPassword: "Test password 123!",
        },
      });
      assert.equal(setup.status, 201);
      const setupBody = await setup.json();
      const cookie = setup.headers
        .get("set-cookie")
        .split(";", 1)[0];
      assert.match(cookie, new RegExp(`^${SESSION_COOKIE_NAME}=`));

      async function registerCow(name, ownershipType, purchaseFields = {}) {
        const response = await request("/api/cows", {
          method: "POST",
          cookie,
          csrf: setupBody.csrfToken,
          body: {
            name,
            breed: "Holstein",
            dateOfBirth: "2020-01-02",
            ownershipType,
            previousCalfCount: 0,
            ...purchaseFields,
          },
        });
        if (response.status !== 201) {
          throw new Error(await response.text());
        }
        const cow = (await response.json()).data;
        cowIds.push(cow.id);
        return cow;
      }

      const purchasedCow = await registerCow("Purchased test cow", "Purchased", {
        purchasePrice: 1250,
        purchaseDate: "2025-03-14",
      });
      const manuallyDeletableCow = await registerCow(
        "Manually deletable purchased cow",
        "Purchased",
        {
          purchasePrice: 980,
          purchaseDate: "2025-02-20",
        },
      );
      const calf = await registerCow("Test calf", "Own Born");
      const unrelatedCow = await registerCow("Unrelated test cow", "Own Born");

      const expenseResponse = await request("/api/cow-expenses", {
        method: "POST",
        cookie,
        csrf: setupBody.csrfToken,
        body: {
          date: "2025-04-02",
          name: "Unrelated feed expense",
          quantity: 3,
          unit: "kg",
          amount: 48,
        },
      });
      assert.equal(expenseResponse.status, 201);
      expenseIds.push((await expenseResponse.json()).data.id);

      const linkResponse = await request(
        `/api/cows/${purchasedCow.id}/calves`,
        {
          method: "POST",
          cookie,
          csrf: setupBody.csrfToken,
          body: { calfId: calf.id },
        },
      );
      assert.equal(linkResponse.status, 201);

      const inseminationResponse = await request(
        `/api/cows/${purchasedCow.id}/inseminations`,
        {
          method: "POST",
          cookie,
          csrf: setupBody.csrfToken,
          body: {
            doctorName: "Test veterinarian",
            tubeColour: "Blue",
            breed: "Holstein",
            inseminationDate: "2025-05-06",
            attemptNumber: 1,
          },
        },
      );
      assert.equal(inseminationResponse.status, 201);
      inseminationIds.push((await inseminationResponse.json()).data.id);

      const purchaseExpense = await CowExpense.findOne({
        cowId: new mongoose.Types.ObjectId(purchasedCow.id),
      });
      assert.ok(purchaseExpense, "registration should create a purchase expense");
      expenseIds.push(purchaseExpense.id);
      const originalPurchaseDate = purchaseExpense.date.toISOString();
      const manuallyDeletableExpense = await CowExpense.findOne({
        cowId: new mongoose.Types.ObjectId(manuallyDeletableCow.id),
      });
      assert.ok(manuallyDeletableExpense);
      expenseIds.push(manuallyDeletableExpense.id);

      const deleted = await request(`/api/cows/${purchasedCow.id}`, {
        method: "DELETE",
        cookie,
        csrf: setupBody.csrfToken,
      });
      assert.equal(deleted.status, 200);
      assert.equal((await deleted.json()).success, true);

      assert.equal(await Cow.findById(purchasedCow.id), null);
      const preservedExpense = await CowExpense.findById(purchaseExpense.id);
      assert.ok(preservedExpense);
      assert.equal(preservedExpense.amount, 1250);
      assert.equal(preservedExpense.date.toISOString(), originalPurchaseDate);
      assert.equal(preservedExpense.name, "Cow Purchase");
      assert.equal(preservedExpense.cowIdentifier, purchasedCow.cowId);
      assert.equal(preservedExpense.cowId, undefined);

      const deletedPurchaseExpenseResponse = await request(
        `/api/cow-expenses/${manuallyDeletableExpense.id}`,
        {
          method: "DELETE",
          cookie,
          csrf: setupBody.csrfToken,
        },
      );
      assert.equal(deletedPurchaseExpenseResponse.status, 200);
      assert.equal(
        await CowExpense.findById(manuallyDeletableExpense.id),
        null,
      );
      assert.ok(await Cow.findById(manuallyDeletableCow.id));

      const detachedInsemination = await Insemination.findById(
        inseminationIds[0],
      );
      assert.ok(detachedInsemination);
      assert.equal(detachedInsemination.cow, null);
      assert.equal(detachedInsemination.cowIdentifier, purchasedCow.cowId);
      assert.equal(detachedInsemination.cowName, purchasedCow.name);
      assert.equal((await Cow.findById(calf.id)).mother, null);
      assert.ok(await Cow.findById(unrelatedCow.id));
      assert.ok(await CowExpense.findById(expenseIds[0]));

      const refreshedCows = await request("/api/cows", { cookie });
      const refreshedCowIds = (await refreshedCows.json()).data.map(
        (cow) => cow.id,
      );
      assert.ok(!refreshedCowIds.includes(purchasedCow.id));

      const invalidId = await request("/api/cows/not-an-object-id", {
        method: "DELETE",
        cookie,
        csrf: setupBody.csrfToken,
      });
      assert.equal(invalidId.status, 400);
      const missingId = new mongoose.Types.ObjectId().toString();
      const missingCow = await request(`/api/cows/${missingId}`, {
        method: "DELETE",
        cookie,
        csrf: setupBody.csrfToken,
      });
      assert.equal(missingCow.status, 404);
      assert.ok(await Cow.findById(unrelatedCow.id));

      const deletedOwnBornCow = await request(`/api/cows/${calf.id}`, {
        method: "DELETE",
        cookie,
        csrf: setupBody.csrfToken,
      });
      assert.equal(deletedOwnBornCow.status, 200);
      assert.equal(await Cow.findById(calf.id), null);
    } finally {
      await Promise.all([
        Cow.deleteMany({ _id: { $in: cowIds } }),
        CowExpense.deleteMany({ _id: { $in: expenseIds } }),
        Insemination.deleteMany({ _id: { $in: inseminationIds } }),
        AuthSession.deleteMany({ adminId: "primary-admin" }),
        Admin.deleteOne({ _id: "primary-admin" }),
      ]);
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
      await mongoose.disconnect();
    }
  },
);
