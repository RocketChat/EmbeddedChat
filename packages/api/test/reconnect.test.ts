import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import EmbeddedChatApi from "../src/EmbeddedChatApi";

const server = { up: true, answers: true, loginAnswers: true };
let sockets: FakeWebSocket[] = [];

class FakeWebSocket {
  readonly OPEN = 1;
  readyState = 0;
  subscriptions: any[] = [];
  logins: string[] = [];
  onopen?: (() => void) | null;
  onclose?: (() => void) | null;
  onmessage?: ((event: { data: string }) => void) | null;

  constructor() {
    sockets.push(this);
    setTimeout(() => {
      if (server.up) {
        this.readyState = 1;
        this.onopen?.();
      } else {
        this.drop();
      }
    }, 10);
  }

  receive(payload: object) {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }

  send(data: string) {
    if (!server.answers) return;
    const { msg, id, method, ...rest } = JSON.parse(data);
    queueMicrotask(() => {
      if (msg === "connect") this.receive({ msg: "connected", session: "s" });
      if (msg === "ping") this.receive({ msg: "pong" });
      if (msg === "sub") {
        this.subscriptions.push(rest);
        this.receive({ msg: "ready", subs: [id] });
      }
      if (method === "login" && server.loginAnswers) {
        this.logins.push(rest.params[0].resume);
        const result = { id: "user", token: "token", tokenExpires: {} };
        this.receive({ msg: "result", id, result });
      }
    });
  }

  drop() {
    this.readyState = 3;
    this.onclose?.();
  }

  // The close event of a dead connection only comes after the browser gives up
  // on the closing handshake.
  close() {
    this.readyState = 2;
    setTimeout(() => this.drop(), 5000);
  }
}

const wait = async (seconds: number) => {
  for (let i = 0; i < seconds; i += 1) {
    mock.timers.tick(1000);
    await new Promise((resolve) => setImmediate(resolve));
  }
};

const openSockets = () => sockets.filter(({ readyState }) => readyState === 1);

const canReceiveMessages = () => {
  const received: string[] = [];
  const listener = ({ _id }: { _id: string }) => received.push(_id);
  api.addMessageListener(listener);
  openSockets().forEach((socket) => {
    if (!socket.subscriptions.some(({ name }) => /room-messages/.test(name)))
      return;
    socket.receive({
      msg: "changed",
      collection: "stream-room-messages",
      fields: { eventName: "GENERAL", args: [{ _id: "message" }] },
    });
  });
  api.removeMessageListener(listener);
  return received.length === 1;
};

let api: EmbeddedChatApi;
const { WebSocket: originalWebSocket, fetch: originalFetch } = globalThis;

beforeEach(async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  Object.assign(server, { up: true, answers: true, loginAnswers: true });
  sockets = [];
  globalThis.WebSocket = FakeWebSocket as any;
  globalThis.fetch = async () => new Response("{}");

  api = new EmbeddedChatApi("http://localhost:3000", "GENERAL", {
    host: "http://localhost:3000",
    getToken: async () => "",
    saveToken: async () => {},
    deleteToken: async () => {},
  });
  await api.auth.setUser({ userId: "user", authToken: "token" });
  const connected = api.connect();
  await wait(1);
  await connected;
  assert.ok(canReceiveMessages());
});

afterEach(() => {
  api.close();
  mock.timers.reset();
  Object.assign(globalThis, {
    WebSocket: originalWebSocket,
    fetch: originalFetch,
  });
});

test("reconnects after the server stops answering", async () => {
  server.answers = false;
  await wait(59);
  server.answers = true;
  await wait(30);

  assert.equal(sockets.length, 2);
  assert.equal(api.sdk.connection.status, "connected");
  assert.ok(canReceiveMessages());
});

test("reconnects when the server accepts sockets but does not answer for minutes", async () => {
  server.answers = false;
  await wait(130);
  server.answers = true;
  await wait(60);

  assert.equal(openSockets().length, 1);
  assert.ok(canReceiveMessages());
});

test("reconnects after an outage of ten minutes", async () => {
  server.up = false;
  sockets[0].drop();
  await wait(600);
  assert.equal(openSockets().length, 0);

  server.up = true;
  await wait(21);

  assert.equal(openSockets().length, 1);
  assert.ok(canReceiveMessages());
});

test("reconnects after every drop of a long session", async () => {
  for (let i = 0; i < 15; i += 1) {
    sockets[sockets.length - 1].drop();
    await wait(3);
    assert.ok(canReceiveMessages(), `drop ${i + 1}`);
  }
});

test("keeps one connection when connect() is called again", async () => {
  const connected = api.connect();
  await wait(1);
  await connected;
  await wait(60);

  assert.equal(sockets.length, 2);
  assert.equal(openSockets().length, 1);
  assert.equal(api.sdk.connection.status, "connected");
  assert.ok(canReceiveMessages());
});

test("stays closed after close()", async () => {
  api.close();
  await wait(120);
  assert.equal(sockets.length, 1);
});

test("stays closed when close() is called during a retry delay", async () => {
  sockets[0].drop();
  api.close();
  await wait(120);
  assert.equal(sockets.length, 1);
});

test("connects again after close() during the handshake", async () => {
  server.answers = false;
  api.connect();
  await wait(1);
  await api.close();
  server.answers = true;
  api.connect();
  await wait(10);

  assert.equal(openSockets().length, 1);
  assert.ok(canReceiveMessages());
});

test("receives messages when the server comes up after connect()", async () => {
  server.up = false;
  let done = false;
  api.connect().then(() => {
    done = true;
  });
  await wait(5);
  server.up = true;
  await wait(30);

  assert.ok(done);
  assert.equal(openSockets().length, 1);
  assert.ok(canReceiveMessages());
});

test("receives each message once after close() while the room is joined", async () => {
  let join = () => {};
  globalThis.fetch = () =>
    new Promise((resolve) => {
      join = () => resolve(new Response("{}"));
    });
  api.connect();
  await wait(1);
  await api.close();
  globalThis.fetch = async () => new Response("{}");
  api.connect();
  join();
  await new Promise((resolve) => setImmediate(resolve));
  const connected = api.connect();
  await wait(1);
  await connected;

  assert.equal(sockets.length, 3);
  const names = openSockets()[0].subscriptions.map(({ name }) => name);
  assert.equal(
    names.filter((name) => name === "stream-room-messages").length,
    1
  );
});

test("logs in again when the connection drops before the login is answered", async () => {
  server.loginAnswers = false;
  let done = false;
  api.connect().then(() => {
    done = true;
  });
  await wait(1);
  server.loginAnswers = true;
  sockets[sockets.length - 1].drop();
  await wait(5);

  assert.ok(done);
  assert.ok(openSockets()[0].logins.length > 0);
  assert.ok(canReceiveMessages());
});

test("logs in again after two drops in a row", async () => {
  server.loginAnswers = false;
  sockets[0].drop();
  await wait(3);
  server.loginAnswers = true;
  sockets[1].drop();
  await wait(5);

  assert.equal(openSockets().length, 1);
  assert.deepEqual(openSockets()[0].logins, ["token"]);
});

test("does not log the previous user in after close()", async () => {
  await api.close();
  api.sdk.account.user = undefined;
  server.loginAnswers = false;
  api.connect();
  await wait(1);
  await api.close();
  server.loginAnswers = true;
  await api.auth.setUser({ userId: "next", authToken: "next" });
  const connected = api.connect();
  await wait(1);
  await connected;

  assert.deepEqual(openSockets()[0].logins, ["next"]);
});
