import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { EmbeddedChatApi } from "../dist/index.mjs";

function createTestApi(mockRest) {
  const api = Object.create(EmbeddedChatApi.prototype);
  api.rid = "room-123";
  api._restRequest = mockRest;
  return api;
}

describe("EmbeddedChatApi room type routing (#1031)", () => {
  it("routes public channels (false / 'c') to channels.* endpoints", async () => {
    const calls = [];
    const api = createTestApi(async (endpoint, method = "GET") => {
      calls.push({ endpoint, method });
      return { success: true };
    });

    await api.joinRoom(false);
    await api.getMessages(false, {}, "c");
    await api.getOlderMessages(false, { offset: 10 }, false);
    await api.getChannelRoles("c");
    await api.getAllFiles(false, "image");
    await api.getChannelMembers("c");

    assert.deepEqual(
      calls.map((c) => c.endpoint),
      [
        "/v1/channels.join",
        "/v1/channels.messages?roomId=room-123",
        "/v1/channels.messages?roomId=room-123&offset=10",
        "/v1/channels.roles?roomId=room-123",
        "/v1/channels.files?roomId=room-123&typeGroup=image",
        "/v1/channels.members?roomId=room-123",
      ]
    );
  });

  it("routes private channels (true / 'p') to groups.* endpoints", async () => {
    const calls = [];
    const api = createTestApi(async (endpoint, method = "GET") => {
      calls.push({ endpoint, method });
      return { success: true };
    });

    await api.joinRoom(true);
    await api.getMessages(false, {}, "p");
    await api.getOlderMessages(false, {}, true);
    await api.getChannelRoles("p");
    await api.getAllFiles(true, "");
    await api.getChannelMembers("p");

    assert.deepEqual(
      calls.map((c) => c.endpoint),
      [
        "/v1/groups.join",
        "/v1/groups.messages?roomId=room-123",
        "/v1/groups.messages?roomId=room-123&offset=0",
        "/v1/groups.roles?roomId=room-123",
        "/v1/groups.files?roomId=room-123",
        "/v1/groups.members?roomId=room-123",
      ]
    );
  });

  it("routes DMs ('d' / 'im') to im.* endpoints and skips join/roles", async () => {
    const calls = [];
    const api = createTestApi(async (endpoint, method = "GET") => {
      calls.push({ endpoint, method });
      return { success: true };
    });

    await api.joinRoom("d");
    await api.getMessages(false, {}, "d");
    await api.getMessages(true, {}, "d");
    await api.getOlderMessages(false, { count: 20 }, "im");
    const rolesRes = await api.getChannelRoles("d");
    await api.getAllFiles("d", "");
    await api.getChannelMembers("d");

    assert.deepEqual(rolesRes, { success: true, roles: [] });
    assert.deepEqual(
      calls.map((c) => c.endpoint),
      [
        "/v1/im.messages?roomId=room-123",
        "/v1/im.messages?roomId=room-123",
        "/v1/im.messages?roomId=room-123&count=20&offset=0",
        "/v1/im.files?roomId=room-123",
        "/v1/im.members?roomId=room-123",
      ]
    );
  });

  it("returns error on invalid room or permission-denied response", async () => {
    const api = createTestApi(async () => {
      throw new Error("error-not-allowed");
    });

    const msgErr = await api.getMessages(false, {}, "d");
    const memErr = await api.getChannelMembers("p");
    assert.equal(msgErr.message, "error-not-allowed");
    assert.equal(memErr.message, "error-not-allowed");
  });
});
