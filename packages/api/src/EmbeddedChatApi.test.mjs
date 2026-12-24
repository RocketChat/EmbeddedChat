import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { EmbeddedChatApi } from "./index.ts";

function createTestApi(mockRest) {
  const api = Object.create(EmbeddedChatApi.prototype);
  api.rid = "room-123";
  api._restRequest = mockRest;
  return api;
}

function attachConnectStubs(api) {
  api.close = () => {};
  api.sdk = {
    connection: { connect: async () => {} },
    account: { loginWithToken: async () => {} },
    stream: () => ({ stop: () => {} }),
  };
  api.auth = { getCurrentUser: async () => ({ authToken: "tok" }) };
  api._applyCredentials = () => {};
  api._activeSubscriptions = [];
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
      ]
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
      ]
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
});
