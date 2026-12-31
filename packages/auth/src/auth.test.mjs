import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Api, ApiError } from "./Api.ts";
import { getRCAppBaseURL } from "./utils/getRCAppBaseURL.ts";
import { getRCAuthorizeURL } from "./utils/getRCAuthorizeURL.ts";
import { ROCKETCHAT_APP_ID } from "./utils/constants.ts";

describe("@embeddedchat/auth URL resolution and Api client", () => {
  it("preserves subpath deployment prefix in getRCAppBaseURL with or without trailing slash", () => {
    assert.equal(
      getRCAppBaseURL("https://chat.example.com/rocketchat"),
      `https://chat.example.com/rocketchat/api/apps/public/${ROCKETCHAT_APP_ID}`
    );
    assert.equal(
      getRCAppBaseURL("https://chat.example.com/rocketchat/"),
      `https://chat.example.com/rocketchat/api/apps/public/${ROCKETCHAT_APP_ID}`
    );
  });

  it("preserves subpath deployment prefix in getRCAuthorizeURL", () => {
    globalThis.window = { location: { origin: "https://app.example.com" } };
    const authUrl = new URL(
      getRCAuthorizeURL(
        "https://chat.example.com/rocketchat",
        "https://app.example.com/callback",
        "client-123"
      )
    );
    assert.equal(authUrl.pathname, "/rocketchat/oauth/authorize");
    assert.equal(authUrl.searchParams.get("client_id"), "client-123");
  });

  it("resolves leading-slash endpoints against subpath baseUrl in Api.request", async () => {
    let requestedUrl = "";
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      requestedUrl = String(url);
      return new Response(JSON.stringify({ status: "success" }), { status: 200 });
    };

    try {
      const api = new Api("https://chat.example.com/rocketchat");
      const res = await api.post("/api/v1/login", { user: "alice" });
      assert.equal(requestedUrl, "https://chat.example.com/rocketchat/api/v1/login");
      assert.deepEqual(res, { data: { status: "success" } });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("throws ApiError instead of SyntaxError when 2xx response contains non-JSON body", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response("<html>Login Page</html>", {
        status: 200,
        headers: { "Content-Type": "text/html" },
      });

    try {
      const api = new Api("https://chat.example.com");
      await assert.rejects(
        () => api.get("/api/v1/me"),
        (err) => err instanceof ApiError && /Invalid JSON response/.test(err.message)
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
