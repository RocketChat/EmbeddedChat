import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "@embeddedchat/auth";
import { EmbeddedChatApi } from "./index.ts";

function createTestApi(mockRest) {
  const api = Object.create(EmbeddedChatApi.prototype);
  api.rid = "room-123";
  api._restRequest = mockRest;
  return api;
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function attachConnectStubs(api, overrides = {}) {
  api.sdk = {
    connection: { connect: async () => {}, close: () => {} },
    account: { loginWithToken: async () => {} },
    stream: () => ({ stop: () => {} }),
    ...overrides.sdk,
  };
  api.auth = {
    getCurrentUser: async () => ({ authToken: "tok" }),
    ...overrides.auth,
  };
  api._applyCredentials = () => {};
  api._activeSubscriptions = [];
  api._connectPromise = null;
  api._connectionGeneration = 0;
  api.onMessageCallbacks = [];
  api.onMessageDeleteCallbacks = [];
  api.onTypingStatusCallbacks = [];
  api.onRoomUpdateCallbacks = [];
}

describe("EmbeddedChatApi channel routing (#1031)", () => {
  it("routes public channels (false) to channels.* endpoints", async () => {
    const calls = [];
    const api = createTestApi(async (endpoint, method = "GET") => {
      calls.push({ endpoint, method });
      return { success: true };
    });

    await api.joinRoom(false);
    await api.getMessages(false, {}, false);
    await api.getMessages(true, {}, false);
    await api.getOlderMessages(false, { offset: 10 }, false);
    await api.getChannelRoles(false);
    await api.getAllFiles(false, "image");
    await api.getChannelMembers(false);

    assert.deepEqual(
      calls.map((c) => c.endpoint),
      [
        "/v1/channels.join",
        "/v1/channels.messages?roomId=room-123",
        "/v1/channels.anonymousread?roomId=room-123",
        "/v1/channels.messages?roomId=room-123&offset=10",
        "/v1/channels.roles?roomId=room-123",
        "/v1/channels.files?roomId=room-123&typeGroup=image",
        "/v1/channels.members?roomId=room-123",
      ],
    );
  });

  it("routes private channels (true) to groups.* endpoints without joining", async () => {
    const calls = [];
    const api = createTestApi(async (endpoint, method = "GET") => {
      calls.push({ endpoint, method });
      return { success: true };
    });

    await api.joinRoom(true);
    await api.getMessages(false, {}, true);
    await api.getOlderMessages(false, {}, true);
    await api.getChannelRoles(true);
    await api.getAllFiles(true, "");
    await api.getChannelMembers(true);

    assert.deepEqual(
      calls.map((c) => c.endpoint),
      [
        "/v1/groups.messages?roomId=room-123",
        "/v1/groups.messages?roomId=room-123&offset=0",
        "/v1/groups.roles?roomId=room-123",
        "/v1/groups.files?roomId=room-123",
        "/v1/groups.members?roomId=room-123",
      ],
    );
  });

  it("respects explicit true/false in connect without calling rooms.info", async () => {
    const publicCalls = [];
    const publicApi = createTestApi(async (endpoint) => {
      publicCalls.push(endpoint);
      return { success: true };
    });
    attachConnectStubs(publicApi);
    await publicApi.connect(false);
    assert.deepEqual(publicCalls, ["/v1/channels.join"]);

    const privateCalls = [];
    const privateApi = createTestApi(async (endpoint) => {
      privateCalls.push(endpoint);
      return { success: true };
    });
    attachConnectStubs(privateApi);
    await privateApi.connect(true);
    assert.deepEqual(privateCalls, []);
  });

  it("resolves room type from channelInfo when connect argument is omitted", async () => {
    const publicCalls = [];
    const publicApi = createTestApi(async (endpoint) => {
      publicCalls.push(endpoint);
      if (endpoint.startsWith("/v1/rooms.info")) {
        return { success: true, room: { _id: "room-123", t: "c" } };
      }
      return { success: true };
    });
    attachConnectStubs(publicApi);
    await publicApi.connect();
    assert.deepEqual(publicCalls, [
      "/v1/rooms.info?roomId=room-123",
      "/v1/channels.join",
    ]);

    const privateCalls = [];
    const privateApi = createTestApi(async (endpoint) => {
      privateCalls.push(endpoint);
      if (endpoint.startsWith("/v1/rooms.info")) {
        return { success: true, room: { _id: "room-123", t: "p" } };
      }
      return { success: true };
    });
    attachConnectStubs(privateApi);
    await privateApi.connect();
    assert.deepEqual(privateCalls, ["/v1/rooms.info?roomId=room-123"]);
  });

  it("does not join when channelInfo fails during connect", async () => {
    const calls = [];
    const api = createTestApi(async (endpoint) => {
      calls.push(endpoint);
      if (endpoint.startsWith("/v1/rooms.info")) {
        return { success: false, errorType: "error-room-not-found" };
      }
      return { success: true };
    });
    attachConnectStubs(api);

    await api.connect();
    assert.deepEqual(calls, ["/v1/rooms.info?roomId=room-123"]);
  });

  it("returns error on invalid room or permission-denied response", async () => {
    const api = createTestApi(async () => {
      throw new Error("error-not-allowed");
    });

    const msgErr = await api.getMessages(false, {}, true);
    const memErr = await api.getChannelMembers(true);
    assert.equal(msgErr.message, "error-not-allowed");
    assert.equal(memErr.message, "error-not-allowed");
  });

  it("ignores stale connect when close is called during pending connection", async () => {
    const connectDeferred = deferred();
    const calls = [];
    const streams = [];
    const api = createTestApi(async (endpoint) => {
      calls.push(endpoint);
      return { success: true };
    });
    attachConnectStubs(api, {
      sdk: {
        connection: { connect: () => connectDeferred.promise, close: () => {} },
        account: { loginWithToken: async () => {} },
        stream: (name) => {
          streams.push(name);
          return { stop: () => {} };
        },
      },
    });

    const pending = api.connect(false);
    await api.close();
    connectDeferred.resolve();
    await pending;

    assert.deepEqual(calls, []);
    assert.deepEqual(streams, []);
  });

  it("ignores stale join and subscriptions when close is called during channelInfo", async () => {
    const infoDeferred = deferred();
    const calls = [];
    const streams = [];
    const api = createTestApi(async (endpoint) => {
      calls.push(endpoint);
      if (endpoint.startsWith("/v1/rooms.info")) {
        return infoDeferred.promise;
      }
      return { success: true };
    });
    attachConnectStubs(api, {
      sdk: {
        connection: { connect: async () => {}, close: () => {} },
        account: { loginWithToken: async () => {} },
        stream: (name) => {
          streams.push(name);
          return { stop: () => {} };
        },
      },
    });

    const pending = api.connect();
    await new Promise((r) => setImmediate(r));
    await api.close();
    infoDeferred.resolve({ success: true, room: { _id: "room-123", t: "c" } });
    await pending;

    assert.deepEqual(calls, ["/v1/rooms.info?roomId=room-123"]);
    assert.deepEqual(streams, []);
  });

  it("allows immediate reconnect after close without stale finally clearing the new promise", async () => {
    const firstConnect = deferred();
    const secondConnect = deferred();
    let count = 0;
    const streams = [];
    const api = createTestApi(async () => ({ success: true }));
    attachConnectStubs(api, {
      sdk: {
        connection: {
          connect: () => {
            count += 1;
            return count === 1 ? firstConnect.promise : secondConnect.promise;
          },
          close: () => {},
        },
        account: { loginWithToken: async () => {} },
        stream: (name) => {
          streams.push(name);
          return { stop: () => {} };
        },
      },
    });

    const p1 = api.connect(true);
    await api.close();
    const p2 = api.connect(true);
    assert.notEqual(p1, p2);

    firstConnect.resolve();
    await p1;
    assert.equal(api.connect(true), p2);

    secondConnect.resolve();
    await p2;
    assert.ok(streams.length > 0);
  });

  it("deduplicates concurrent connect calls", async () => {
    const connectDeferred = deferred();
    let connectCalls = 0;
    const api = createTestApi(async () => ({ success: true }));
    attachConnectStubs(api, {
      sdk: {
        connection: {
          connect: () => {
            connectCalls += 1;
            return connectDeferred.promise;
          },
          close: () => {},
        },
        account: { loginWithToken: async () => {} },
        stream: () => ({ stop: () => {} }),
      },
    });

    const p1 = api.connect(true);
    const p2 = api.connect(true);
    assert.equal(p1, p2);
    assert.equal(connectCalls, 1);

    connectDeferred.resolve();
    await Promise.all([p1, p2]);
  });

  it("ignores rejected stale connection without closing the newer connection", async () => {
    const firstConnect = deferred();
    const secondConnect = deferred();
    let connectCalls = 0;
    let closeCalls = 0;
    const streams = [];
    const api = createTestApi(async () => ({ success: true }));
    attachConnectStubs(api, {
      sdk: {
        connection: {
          connect: () => {
            connectCalls += 1;
            return connectCalls === 1
              ? firstConnect.promise
              : secondConnect.promise;
          },
          close: () => {
            closeCalls += 1;
          },
        },
        account: { loginWithToken: async () => {} },
        stream: (name) => {
          streams.push(name);
          return { stop: () => {} };
        },
      },
    });

    const p1 = api.connect(true);
    await api.close();
    const closeCountBeforeReconnect = closeCalls;
    const p2 = api.connect(true);

    firstConnect.reject(new Error("stale disconnect"));
    await p1;
    assert.equal(closeCalls, closeCountBeforeReconnect + 1);
    assert.equal(api.connect(true), p2);

    secondConnect.resolve();
    await p2;
    assert.ok(streams.length > 0);
  });
});

describe("EmbeddedChatApi login error handling", () => {
  function createLoginTestApi(loginError) {
    const api = Object.create(EmbeddedChatApi.prototype);
    api.auth = {
      loginWithPassword: async () => {
        throw loginError;
      },
    };
    return api;
  }

  it("returns error field for HTTP 400 totp-required and totp-invalid", async () => {
    const totpRequired = new ApiError(
      new Response(JSON.stringify({ error: "totp-required" }), { status: 400 }),
      "totp required",
    );
    const totpInvalid = new ApiError(
      new Response(JSON.stringify({ error: "totp-invalid" }), { status: 400 }),
      "totp invalid",
    );

    assert.deepEqual(
      await createLoginTestApi(totpRequired).login("user", "pass", ""),
      { error: "totp-required" },
    );
    assert.deepEqual(
      await createLoginTestApi(totpInvalid).login("user", "pass", "000000"),
      { error: "totp-invalid" },
    );
  });

  it("returns error field for HTTP 401 and 403 responses", async () => {
    const unauthorized = new ApiError(
      new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 }),
      "unauthorized",
    );
    const forbidden = new ApiError(
      new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 }),
      "forbidden",
    );

    assert.deepEqual(
      await createLoginTestApi(unauthorized).login("user", "wrong", ""),
      { error: "Unauthorized" },
    );
    assert.deepEqual(
      await createLoginTestApi(forbidden).login("user", "pass", ""),
      { error: "Forbidden" },
    );
  });

  it("falls back to HTTP status when a 400/401/403 body is not valid JSON", async () => {
    const forbiddenPlain = new ApiError(
      new Response("Forbidden", { status: 403 }),
      "forbidden",
    );

    assert.deepEqual(
      await createLoginTestApi(forbiddenPlain).login("user", "pass", ""),
      { error: 403 },
    );
  });

  it("re-throws non-400/401/403 ApiError responses such as HTTP 500", async () => {
    const serverError = new ApiError(
      new Response(JSON.stringify({ error: "Internal Server Error" }), {
        status: 500,
      }),
      "server error",
    );

    await assert.rejects(
      () => createLoginTestApi(serverError).login("user", "pass", ""),
      (err) => err === serverError,
    );
  });
});
