import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Api, ApiError } from "./Api.ts";
import { rocketChatAuth } from "./auth.ts";
import RocketChatAuth from "./RocketChatAuth.ts";
import getAuthorizationUrl from "./getAuthorizationUrl.ts";
import handleSecureLogin from "./handleSecureLogin.ts";
import { getRCAppBaseURL } from "./utils/getRCAppBaseURL.ts";
import { getRCAuthorizeURL } from "./utils/getRCAuthorizeURL.ts";
import { tokenRequestHandler } from "./utils/tokenRequestHandler.ts";

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function createAuth(overrides = {}) {
  const tokens = { value: null };
  const calls = { save: [], get: 0, delete: 0 };
  const auth = rocketChatAuth({
    host: "https://chat.example.com",
    saveToken: async (token) => {
      calls.save.push(token);
      tokens.value = token;
    },
    getToken: async () => {
      calls.get += 1;
      return tokens.value;
    },
    deleteToken: async () => {
      calls.delete += 1;
      tokens.value = null;
    },
    ...overrides,
  });
  return { auth, tokens, calls };
}

function mockResponse({ ok = true, status = 200, body = "{}" } = {}) {
  return {
    ok,
    status,
    text: async () => body,
    json: async () => JSON.parse(body),
  };
}

async function withMockGlobals({ fetchImpl, windowImpl }, fn) {
  const prevFetch = globalThis.fetch;
  const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, "window");
  const prevWindow = globalThis.window;

  if (fetchImpl !== undefined) {
    globalThis.fetch = fetchImpl;
  }
  if (windowImpl !== undefined) {
    globalThis.window = windowImpl;
  }

  try {
    return await fn();
  } finally {
    globalThis.fetch = prevFetch;
    if (hadWindow) {
      globalThis.window = prevWindow;
    } else {
      delete globalThis.window;
    }
  }
}

describe("Api", () => {
  it("parses JSON and empty responses, and throws ApiError on non-OK status", async () => {
    const requests = [];
    await withMockGlobals(
      {
        fetchImpl: async (url, init) => {
          requests.push({ url, init });
          if (url.endsWith("/empty")) {
            return mockResponse({ ok: true, status: 204, body: "" });
          }
          if (url.endsWith("/fail")) {
            return mockResponse({ ok: false, status: 401, body: "{}" });
          }
          return mockResponse({
            ok: true,
            status: 200,
            body: JSON.stringify({ ok: true }),
          });
        },
      },
      async () => {
        const api = new Api("https://chat.example.com");
        assert.deepEqual(await api.post("/ok", { a: 1 }), {
          data: { ok: true },
        });
        assert.equal(requests[0].init.method, "POST");
        assert.equal(requests[0].init.body, JSON.stringify({ a: 1 }));
        assert.deepEqual(await api.get("/empty"), { data: {} });
        await assert.rejects(
          () => api.delete("/fail"),
          (err) => err instanceof ApiError && err.response.status === 401
        );
      }
    );
  });
});

describe("RocketChatAuth session flows", () => {
  it("logs in with password, persists token, and notifies listeners", async () => {
    const { auth, calls } = createAuth();
    const events = [];
    await auth.onAuthChange((user) => events.push(user));

    await withMockGlobals(
      {
        fetchImpl: async () =>
          mockResponse({
            body: JSON.stringify({
              status: "success",
              data: { userId: "u1", authToken: "tok-1" },
            }),
          }),
      },
      async () => {
        const data = await auth.loginWithPassword({
          user: "alice",
          password: "secret",
        });
        assert.equal(data.authToken, "tok-1");
      }
    );

    assert.deepEqual(calls.save, ["tok-1"]);
    assert.deepEqual(events, [null, { userId: "u1", authToken: "tok-1" }]);
  });

  it("rejects login when response is missing authToken", async () => {
    const { auth, calls } = createAuth();
    await withMockGlobals(
      {
        fetchImpl: async () =>
          mockResponse({
            body: JSON.stringify({ status: "success", data: {} }),
          }),
      },
      async () => {
        await assert.rejects(
          () => auth.loginWithPassword({ user: "alice", password: "secret" }),
          /missing the session token/
        );
      }
    );
    assert.deepEqual(calls.save, []);
    assert.equal(auth.currentUser, null);
  });

  it("revokes newly issued token if saveToken fails", async () => {
    const logoutCalls = [];
    const { auth } = createAuth({
      saveToken: async () => {
        throw new Error("storage blocked");
      },
    });

    await withMockGlobals(
      {
        fetchImpl: async (url, init) => {
          if (url.endsWith("/api/v1/login")) {
            return mockResponse({
              body: JSON.stringify({
                data: { userId: "u1", authToken: "tok-new" },
              }),
            });
          }
          logoutCalls.push({ url, headers: init.headers });
          return mockResponse({ body: JSON.stringify({ status: "success" }) });
        },
      },
      async () => {
        await assert.rejects(
          () => auth.loginWithPassword({ user: "alice", password: "secret" }),
          /storage blocked/
        );
      }
    );

    assert.equal(logoutCalls.length, 1);
    assert.equal(logoutCalls[0].headers["X-Auth-Token"], "tok-new");
    assert.equal(logoutCalls[0].headers["X-User-Id"], "u1");
    assert.equal(auth.currentUser, null);
  });

  it("throws AggregateError when both saveToken and fallback revocation fail", async () => {
    const { auth } = createAuth({
      saveToken: async () => {
        throw new Error("storage blocked");
      },
    });

    await withMockGlobals(
      {
        fetchImpl: async (url) => {
          if (url.endsWith("/api/v1/login")) {
            return mockResponse({
              body: JSON.stringify({
                data: { userId: "u1", authToken: "tok-new" },
              }),
            });
          }
          return mockResponse({ ok: false, status: 500, body: "{}" });
        },
      },
      async () => {
        await assert.rejects(
          () => auth.loginWithPassword({ user: "alice", password: "secret" }),
          (err) =>
            err instanceof AggregateError &&
            err.errors.length === 2 &&
            /could not be revoked/.test(err.message)
        );
      }
    );
  });

  it("persists OAuth service token and resumes without revoking existing token on saveToken error", async () => {
    const { auth, calls } = createAuth();
    await withMockGlobals(
      {
        fetchImpl: async () =>
          mockResponse({
            body: JSON.stringify({
              data: { userId: "u1", authToken: "tok-oauth" },
            }),
          }),
      },
      async () => {
        const res = await auth.loginWithOAuthServiceToken({
          service: "google",
          access_token: "ext-tok",
        });
        assert.equal(res.authToken, "tok-oauth");
      }
    );
    assert.deepEqual(calls.save, ["tok-oauth"]);

    let logoutCalls = 0;
    const failingResumeAuth = createAuth({
      saveToken: async () => {
        throw new Error("disk full");
      },
    }).auth;

    await withMockGlobals(
      {
        fetchImpl: async (url) => {
          if (url.endsWith("/api/v1/logout")) {
            logoutCalls += 1;
          }
          return mockResponse({
            body: JSON.stringify({
              data: { userId: "u1", authToken: "tok-existing" },
            }),
          });
        },
      },
      async () => {
        await assert.rejects(
          () => failingResumeAuth.loginWithResumeToken("tok-existing"),
          /disk full/
        );
      }
    );
    assert.equal(logoutCalls, 0);
  });

  it("save() is a safe no-op when unauthenticated or interrupted by logout", async () => {
    const { auth, calls } = createAuth();
    await auth.save();
    assert.deepEqual(calls.save, []);

    await auth.setUser({ userId: "u1", authToken: "tok-save" });
    calls.save.length = 0;

    await auth.save();
    assert.deepEqual(calls.save, ["tok-save"]);
    calls.save.length = 0;

    const deleteGate = deferred();
    const raceAuth = new RocketChatAuth({
      host: "https://chat.example.com",
      saveToken: async (tok) => calls.save.push(tok),
      getToken: async () => null,
      deleteToken: () => deleteGate.promise,
    });
    await raceAuth.setUser({ userId: "u1", authToken: "tok-race" });
    calls.save.length = 0;

    await withMockGlobals(
      { fetchImpl: async () => mockResponse({ body: "{}" }) },
      async () => {
        const logoutPromise = raceAuth.logout();
        const savePromise = raceAuth.save();
        deleteGate.resolve();
        await Promise.all([logoutPromise, savePromise]);
      }
    );
    assert.deepEqual(calls.save, []);
    assert.equal(raceAuth.currentUser, null);
  });

  it("skips listener notification in save() if logout() interrupts mid-saveToken", async () => {
    const saveGate = deferred();
    const events = [];
    const auth = rocketChatAuth({
      host: "https://chat.example.com",
      saveToken: () => saveGate.promise,
      getToken: async () => null,
      deleteToken: async () => {},
    });

    await auth.onAuthChange((user) => events.push(user));
    auth.currentUser = { userId: "u1", authToken: "tok-mid" };
    events.length = 0;

    await withMockGlobals(
      { fetchImpl: async () => mockResponse({ body: "{}" }) },
      async () => {
        const savePromise = auth.save();
        const logoutPromise = auth.logout();
        saveGate.resolve();
        await Promise.all([savePromise, logoutPromise]);
      }
    );

    assert.deepEqual(events, [null]);
    assert.equal(auth.currentUser, null);
  });

  it("load() restores valid session, ignores missing token, swallows 401, and rethrows 500", async () => {
    const { auth: emptyAuth, calls: emptyCalls } = createAuth();
    let fetchCalls = 0;
    await withMockGlobals(
      {
        fetchImpl: async () => {
          fetchCalls += 1;
          return mockResponse();
        },
      },
      async () => {
        await emptyAuth.load();
      }
    );
    assert.equal(emptyCalls.get, 1);
    assert.equal(fetchCalls, 0);
    assert.equal(emptyAuth.currentUser, null);

    const { auth, tokens, calls } = createAuth();
    tokens.value = "valid-tok";
    const events = [];
    await auth.onAuthChange((u) => events.push(u));
    await withMockGlobals(
      {
        fetchImpl: async (url, init) => {
          assert.equal(url, "https://chat.example.com/api/v1/login");
          assert.deepEqual(JSON.parse(init.body), { resume: "valid-tok" });
          return mockResponse({
            body: JSON.stringify({
              data: { userId: "u1", authToken: "valid-tok-refreshed" },
            }),
          });
        },
      },
      async () => {
        await auth.load();
      }
    );
    assert.deepEqual(auth.currentUser, {
      userId: "u1",
      authToken: "valid-tok-refreshed",
    });
    assert.deepEqual(calls.save, ["valid-tok-refreshed"]);
    assert.equal(events.at(-1).authToken, "valid-tok-refreshed");

    const { auth: expiredAuth, tokens: expiredTokens } = createAuth();
    expiredTokens.value = "stale-tok";

    await withMockGlobals(
      {
        fetchImpl: async () =>
          mockResponse({ ok: false, status: 401, body: "{}" }),
      },
      async () => {
        await expiredAuth.load();
      }
    );
    assert.equal(expiredAuth.currentUser, null);

    await withMockGlobals(
      {
        fetchImpl: async () =>
          mockResponse({ ok: false, status: 500, body: "{}" }),
      },
      async () => {
        await assert.rejects(
          () => expiredAuth.load(),
          (err) => err instanceof ApiError && err.response.status === 500
        );
      }
    );
  });

  it("retries failed logout revocations on subsequent logout() calls", async () => {
    const { auth, tokens } = createAuth();
    await auth.setUser({ userId: "u1", authToken: "tok-retry" });

    let logoutAttempts = 0;
    await withMockGlobals(
      {
        fetchImpl: async (url) => {
          if (url.endsWith("/api/v1/logout")) {
            logoutAttempts += 1;
            if (logoutAttempts === 1) {
              return mockResponse({ ok: false, status: 500, body: "{}" });
            }
          }
          return mockResponse({ body: JSON.stringify({ status: "success" }) });
        },
      },
      async () => {
        await assert.rejects(
          () => auth.logout(),
          (err) => err instanceof ApiError && err.response.status === 500
        );
        assert.equal(auth.currentUser, null);
        assert.equal(tokens.value, null);

        await auth.logout();
        assert.equal(logoutAttempts, 2);

        await auth.logout();
        assert.equal(logoutAttempts, 2);
      }
    );
  });

  it("surfaces interrupted non-401 restore errors during concurrent logout", async () => {
    const restoreGate = deferred();
    const { auth, tokens } = createAuth();
    tokens.value = "tok-restore";

    await withMockGlobals(
      {
        fetchImpl: async (url) => {
          if (url.endsWith("/api/v1/login")) {
            return restoreGate.promise;
          }
          return mockResponse();
        },
      },
      async () => {
        const loadPromise = auth.load();
        const logoutPromise = auth.logout();
        restoreGate.resolve(
          mockResponse({ ok: false, status: 503, body: "{}" })
        );
        await assert.rejects(
          () => loadPromise,
          (err) => err instanceof ApiError && err.response.status === 503
        );
        await assert.rejects(
          () => logoutPromise,
          (err) => err instanceof ApiError && err.response.status === 503
        );
      }
    );
    assert.equal(auth.currentUser, null);
  });

  it("getCurrentUser() uses cache within TTL and clears token on refresh 401", async () => {
    const { auth, tokens, calls } = createAuth();
    await auth.setUser({ userId: "u1", authToken: "tok-1" });

    let fetchCount = 0;
    await withMockGlobals(
      {
        fetchImpl: async () => {
          fetchCount += 1;
          return mockResponse({ ok: false, status: 401, body: "{}" });
        },
      },
      async () => {
        const cached = await auth.getCurrentUser(false);
        assert.equal(cached.authToken, "tok-1");
        assert.equal(fetchCount, 0);

        const refreshed = await auth.getCurrentUser(true);
        assert.equal(refreshed, null);
        assert.equal(fetchCount, 1);
      }
    );
    assert.equal(calls.delete, 1);
    assert.equal(tokens.value, null);
  });

  it("logout() skips server revocation if userId is missing and clears session", async () => {
    const { auth, tokens, calls } = createAuth();
    await auth.setUser({ authToken: "tok-no-id" });

    let fetchCalls = 0;
    await withMockGlobals(
      {
        fetchImpl: async () => {
          fetchCalls += 1;
          return mockResponse();
        },
      },
      async () => {
        await auth.logout();
      }
    );

    assert.equal(fetchCalls, 0);
    assert.equal(calls.delete, 1);
    assert.equal(tokens.value, null);
    assert.equal(auth.currentUser, null);
  });

  it("interrupts an in-flight login when logout() is called concurrently", async () => {
    const loginGate = deferred();
    const calls = { save: [], delete: 0, revocations: [] };
    const auth = rocketChatAuth({
      host: "https://chat.example.com",
      saveToken: async (tok) => calls.save.push(tok),
      getToken: async () => null,
      deleteToken: async () => {
        calls.delete += 1;
      },
    });

    await withMockGlobals(
      {
        fetchImpl: async (url, init) => {
          if (url.endsWith("/api/v1/login")) {
            return loginGate.promise;
          }
          if (url.endsWith("/api/v1/logout")) {
            calls.revocations.push(init.headers);
          }
          return mockResponse();
        },
      },
      async () => {
        const loginPromise = auth.loginWithPassword({
          user: "alice",
          password: "secret",
        });
        const logoutPromise = auth.logout();
        loginGate.resolve(
          mockResponse({
            body: JSON.stringify({ data: { userId: "u1", authToken: "t1" } }),
          })
        );
        await assert.rejects(() => loginPromise, /interrupted by logout/);
        await logoutPromise;
      }
    );

    assert.deepEqual(calls.save, []);
    assert.equal(calls.delete, 1);
    assert.equal(auth.currentUser, null);
  });
});

describe("handleSecureLogin and tokenRequestHandler", () => {
  it("fails clearly when called outside a browser", async () => {
    const api = new Api("https://chat.example.com");
    await withMockGlobals({ windowImpl: undefined }, async () => {
      await assert.rejects(
        () => handleSecureLogin({ api }, "get"),
        /can only be called in browser/
      );
    });
  });

  it("guards missing appInfo, missing allowedOrigins, disallowed origin, and undefined action", async () => {
    const api = new Api("https://chat.example.com");
    await withMockGlobals(
      {
        windowImpl: { location: { origin: "https://app.example.com" } },
        fetchImpl: async () => mockResponse({ ok: false, status: 404 }),
      },
      async () => {
        await assert.rejects(
          () => handleSecureLogin({ api }, "get"),
          /EmbeddedChatApp not found on the server/
        );
      }
    );

    await withMockGlobals(
      {
        windowImpl: { location: { origin: "https://app.example.com" } },
        fetchImpl: async () =>
          mockResponse({
            ok: true,
            body: JSON.stringify({ config: {} }),
          }),
      },
      async () => {
        await assert.rejects(
          () => handleSecureLogin({ api }, "get"),
          /Origin configuration error/
        );
      }
    );

    await withMockGlobals(
      {
        windowImpl: { location: { origin: "https://app.example.com" } },
        fetchImpl: async () =>
          mockResponse({
            ok: true,
            body: JSON.stringify({
              config: { allowedOrigins: ["https://other.example.com"] },
            }),
          }),
      },
      async () => {
        await assert.rejects(
          () => handleSecureLogin({ api }, "get"),
          /Origin configuration error/
        );
      }
    );

    await withMockGlobals(
      {
        windowImpl: { location: { origin: "https://app.example.com" } },
        fetchImpl: async (url) => {
          if (url.endsWith("/info")) {
            return mockResponse({
              ok: true,
              body: JSON.stringify({
                config: { allowedOrigins: ["https://app.example.com"] },
              }),
            });
          }
          return mockResponse({
            ok: true,
            body: JSON.stringify({ token: "t" }),
          });
        },
      },
      async () => {
        assert.deepEqual(await handleSecureLogin({ api }, "get"), {
          token: "t",
        });
        await assert.rejects(
          () => handleSecureLogin({ api }, "unknown"),
          /Undefined action: unknown/
        );
      }
    );
  });

  it("handles missing cookie 400, empty 204, and non-OK responses in tokenRequestHandler", async () => {
    await withMockGlobals(
      {
        fetchImpl: async (url, init) => {
          if (init.method === "GET") {
            return mockResponse({
              ok: false,
              status: 400,
              body: JSON.stringify("ec-token not found"),
            });
          }
          if (init.method === "DELETE") {
            return mockResponse({ ok: true, status: 204, body: "" });
          }
          if (url.endsWith("/err")) {
            return mockResponse({ ok: false, status: 500, body: "" });
          }
          return mockResponse({
            ok: true,
            status: 200,
            body: JSON.stringify({ saved: true }),
          });
        },
      },
      async () => {
        assert.equal(
          await tokenRequestHandler("GET", "https://chat.example.com/t"),
          null
        );
        assert.equal(
          await tokenRequestHandler("DELETE", "https://chat.example.com/t"),
          null
        );
        assert.deepEqual(
          await tokenRequestHandler(
            "POST",
            "https://chat.example.com/t",
            "tok-1"
          ),
          { saved: true }
        );
        await assert.rejects(
          () =>
            tokenRequestHandler("POST", "https://chat.example.com/err", "tok"),
          /Session cookie POST failed \(HTTP 500\)/
        );
      }
    );
  });
});

describe("auth URL utilities", () => {
  it("resolves OAuth authorize URLs and RC app base URL", () => {
    assert.equal(
      getAuthorizationUrl({ authorizePath: "https://idp.example.com/auth" }),
      "https://idp.example.com/auth"
    );
    assert.equal(
      getAuthorizationUrl({
        authorizePath: "/oauth/authorize",
        serverURL: "https://idp.example.com",
      }),
      "https://idp.example.com/oauth/authorize"
    );
    assert.equal(
      getRCAppBaseURL("https://chat.example.com"),
      "https://chat.example.com/api/apps/public/4c977b2e-eda2-4627-8bfe-2d0358304a79"
    );
  });

  it("builds getRCAuthorizeURL using window.location.origin as encoded state", async () => {
    await withMockGlobals(
      { windowImpl: { location: { origin: "https://app.example.com" } } },
      async () => {
        const result = getRCAuthorizeURL(
          "https://chat.example.com",
          "https://app.example.com/cb",
          "cid-1"
        );
        const parsed = new URL(result);
        assert.equal(parsed.searchParams.get("client_id"), "cid-1");
        assert.equal(
          parsed.searchParams.get("redirect_uri"),
          "https://app.example.com/cb"
        );
        assert.equal(
          parsed.searchParams.get("state"),
          encodeURIComponent("https://app.example.com")
        );
      }
    );
  });
});
