import assert from "node:assert/strict";
import test from "node:test";

import EmbeddedChatApi from "../dist/EmbeddedChatApi.test.mjs";

const withTimeout = (promise, message) =>
  Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(message)), 250)
    ),
  ]);

const createApi = () => {
  const api = Object.create(EmbeddedChatApi.prototype);
  let connectCalls = 0;
  let loginCalls = 0;
  let currentUser = { authToken: "old-token", userId: "old-user" };
  let closeCalls = 0;
  let resolveFirstHandshake;
  let rejectFirstHandshake;
  const firstHandshake = new Promise((resolve, reject) => {
    resolveFirstHandshake = resolve;
    rejectFirstHandshake = reject;
  });

  Object.assign(api, {
    rid: "room-id",
    _connectPromise: null,
    _cancelConnect: null,
    _activeSubscriptions: [],
    _connectionGeneration: 0,
    onMessageCallbacks: [],
    onMessageDeleteCallbacks: [],
    onTypingStatusCallbacks: [],
    onActionTriggeredCallbacks: [],
    onUiInteractionCallbacks: [],
    typingUsers: [],
    auth: {
      logout: async () => {
        currentUser = null;
      },
      getCurrentUser: async () => currentUser,
    },
    joinRoom: async () => undefined,
    sdk: {
      connection: {
        connect: () => {
          connectCalls += 1;
          return connectCalls === 1 ? firstHandshake : Promise.resolve();
        },
        close: () => {
          closeCalls += 1;
        },
      },
      account: {
        uid: null,
        loginWithToken: async () => {
          loginCalls += 1;
        },
      },
      rest: { setCredentials: () => undefined },
      stream: () => ({ stop: () => undefined }),
    },
  });

  return {
    api,
    getCloseCalls: () => closeCalls,
    getConnectCalls: () => connectCalls,
    getLoginCalls: () => loginCalls,
    login: () => {
      currentUser = { authToken: "new-token", userId: "new-user" };
    },
    rejectFirstHandshake,
    resolveFirstHandshake,
  };
};

test("logout during handshake allows the next login to reconnect", async () => {
  const { api, getConnectCalls, getLoginCalls, login, resolveFirstHandshake } =
    createApi();

  const interruptedConnect = api.connect();
  assert.equal(getConnectCalls(), 1);

  await api.logout();
  await assert.rejects(
    withTimeout(interruptedConnect, "the interrupted connection did not settle"),
    { name: "ConnectionCancelledError" }
  );

  login();
  await withTimeout(api.connect(), "the next connection did not settle");
  assert.equal(getConnectCalls(), 2);
  assert.equal(getLoginCalls(), 1);

  // Let the abandoned DDP promise settle and verify its finalizer does not
  // interfere with later connection attempts.
  resolveFirstHandshake();
  await Promise.resolve();
  await withTimeout(api.connect(), "a later connection did not settle");
  assert.equal(getConnectCalls(), 3);
});

test("a stale connection attempt that fails does not close the newer session", async () => {
  const { api, getCloseCalls, login, rejectFirstHandshake } = createApi();

  const interruptedConnect = api.connect();
  await api.logout();
  await assert.rejects(
    withTimeout(interruptedConnect, "the interrupted connection did not settle"),
    { name: "ConnectionCancelledError" }
  );

  login();
  await withTimeout(api.connect(), "the next connection did not settle");
  const closeCallsAfterReconnect = getCloseCalls();
  const generationAfterReconnect = api._connectionGeneration;
  const subscriptionsAfterReconnect = api._activeSubscriptions.length;

  // The abandoned handshake now fails. Its error handling must leave the
  // current connection and its subscriptions alone.
  rejectFirstHandshake(new Error("old handshake failed"));
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(getCloseCalls(), closeCallsAfterReconnect);
  assert.equal(api._connectionGeneration, generationAfterReconnect);
  assert.equal(api._activeSubscriptions.length, subscriptionsAfterReconnect);
});
