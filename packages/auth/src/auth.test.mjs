import test from "node:test";
import assert from "node:assert/strict";
import handleSecureLogin from "./handleSecureLogin.ts";
import { getRCAppInfo } from "./utils/getRCAppInfo.ts";
import { tokenRequestHandler } from "./utils/tokenRequestHandler.ts";

test("handleSecureLogin throws clear browser environment error in SSR/Node", async () => {
  const originalWindow = globalThis.window;
  delete globalThis.window;

  try {
    await assert.rejects(
      () =>
        handleSecureLogin({
          config: { api: { baseUrl: "https://chat.example.com" } },
          action: "get",
        }),
      /browser environment/
    );
  } finally {
    if (originalWindow !== undefined) {
      globalThis.window = originalWindow;
    }
  }
});

test("handleSecureLogin throws origin configuration error when allowedOrigins is missing", async () => {
  const originalWindow = globalThis.window;
  const originalFetch = globalThis.fetch;

  globalThis.window = { location: { origin: "https://app.example.com" } };
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({}),
  });

  try {
    await assert.rejects(
      () =>
        handleSecureLogin({
          config: { api: { baseUrl: "https://chat.example.com" } },
          action: "get",
        }),
      /Origin configuration error/
    );
  } finally {
    globalThis.window = originalWindow;
    globalThis.fetch = originalFetch;
  }
});

test("handleSecureLogin normalizes trailing slash and handles empty 204 responses", async () => {
  const originalWindow = globalThis.window;
  const originalFetch = globalThis.fetch;
  const requestedUrls = [];

  globalThis.window = { location: { origin: "https://app.example.com" } };
  globalThis.fetch = async (url) => {
    requestedUrls.push(String(url));
    if (String(url).endsWith("/info")) {
      return {
        ok: true,
        json: async () => ({
          config: { allowedOrigins: ["https://app.example.com"] },
        }),
      };
    }
    return {
      ok: true,
      status: 204,
      text: async () => "",
    };
  };

  try {
    const result = await handleSecureLogin({
      config: { api: { baseUrl: "https://chat.example.com///" } },
      action: "delete",
    });

    assert.equal(result, null);
    assert.ok(requestedUrls[1].endsWith("/auth-token"));
    assert.ok(!requestedUrls[1].includes("//auth-token"));
  } finally {
    globalThis.window = originalWindow;
    globalThis.fetch = originalFetch;
  }
});

test("getRCAppInfo returns null on network or invalid JSON failures", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("Network failure");
  };

  try {
    const info = await getRCAppInfo("https://chat.example.com");
    assert.equal(info, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("tokenRequestHandler returns null on 400 missing cookie response", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: false,
    status: 400,
    text: async () => JSON.stringify("ec-token not found"),
  });

  try {
    const result = await tokenRequestHandler(
      "GET",
      "https://chat.example.com/api/apps/public/test/auth-token"
    );
    assert.equal(result, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("RocketChatAuth.handleSecureLogin delegates options object properly", async () => {
  const { default: RocketChatAuth } = await import("./RocketChatAuth.ts");
  const originalWindow = globalThis.window;
  const originalFetch = globalThis.fetch;

  globalThis.window = { location: { origin: "https://app.example.com" } };
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/info")) {
      return {
        ok: true,
        json: async () => ({
          config: { allowedOrigins: ["https://app.example.com"] },
        }),
      };
    }
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ success: true }),
    };
  };

  try {
    const auth = new RocketChatAuth({ host: "https://chat.example.com" });
    const res = await auth.handleSecureLogin("save", "secret-token");
    assert.deepEqual(res, { success: true });
  } finally {
    globalThis.window = originalWindow;
    globalThis.fetch = originalFetch;
  }
});
