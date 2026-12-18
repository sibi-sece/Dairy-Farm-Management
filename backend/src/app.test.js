import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import app from "./app.js";

test("allows credentialed CORS from the production frontend origin", async () => {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();

  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/auth/login`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://dairy-farm-management-orpin.vercel.app",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type",
      },
    });

    assert.equal(response.status, 204);
    assert.equal(
      response.headers.get("access-control-allow-origin"),
      "https://dairy-farm-management-orpin.vercel.app",
    );
    assert.equal(
      response.headers.get("access-control-allow-credentials"),
      "true",
    );

    const untrustedResponse = await fetch(
      `http://127.0.0.1:${address.port}/api/auth/login`,
      {
        method: "OPTIONS",
        headers: {
          Origin: "https://untrusted.example",
          "Access-Control-Request-Method": "POST",
        },
      },
    );
    assert.equal(untrustedResponse.status, 403);
    assert.equal(
      untrustedResponse.headers.get("access-control-allow-origin"),
      null,
    );
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
