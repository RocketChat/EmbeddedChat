import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

// The browser build resolves the auth workspace's ESM entry.
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@embeddedchat/auth") {
      return nextResolve(
        new URL("../../auth/dist/index.mjs", import.meta.url).href,
        context
      );
    }
    return nextResolve(specifier, context);
  },
});
const { EmbeddedChatApi } = await import("../dist/index.mjs").finally(() =>
  hooks.deregister()
);

const identityError = { errorType: "error-could-not-save-identity" };

for (const [name, makeError, expected] of [
  [
    "a 400 response for a taken username",
    () => Response.json(identityError, { status: 400 }),
    "user-1",
  ],
  ["an existing parsed error", () => identityError, "user-1"],
  [
    "an unrelated 400 response",
    () => Response.json({ errorType: "other" }, { status: 400 }),
    undefined,
  ],
  [
    "a non-JSON 400 response",
    () => new Response("Bad request", { status: 400 }),
    undefined,
  ],
  [
    "a server failure",
    () => Response.json(identityError, { status: 503 }),
    undefined,
  ],
]) {
  test(`handles ${name}`, async (context) => {
    context.mock.method(console, "error", () => {});
    const api = Object.create(EmbeddedChatApi.prototype);
    api._restRequest = async () => {
      throw makeError();
    };
    api.updateUserNameThroughSuggestion = async (id) => id;

    assert.equal(await api.updateUserUsername("user-1", "Jane Doe"), expected);
  });
}
