import assert from "node:assert/strict";
import test from "node:test";
import { GeminiAdapter, OllamaAdapter, OpenAIAdapter } from "../dist/index.mjs";

for (const Adapter of [OpenAIAdapter, GeminiAdapter, OllamaAdapter]) {
  test(`${Adapter.name} treats undefined options as omitted`, async (t) => {
    const fetch = t.mock.method(globalThis, "fetch", async () =>
      Response.json({})
    );
    const context = { history: [], roomId: "room", userId: "user" };
    await new Adapter({}).sendPrompt(context, "hello");
    await new Adapter({ baseUrl: undefined }).sendPrompt(context, "hello");
    await new Adapter({
      model: undefined,
      baseUrl: undefined,
      headers: undefined,
      tasks: undefined,
      assistantUsername: undefined,
      ...(Adapter === OpenAIAdapter && { maxTokens: undefined }),
    }).sendPrompt(context, "hello");

    const [defaults, clearedUrl, explicit] = fetch.mock.calls;
    assert.deepEqual(clearedUrl.arguments, defaults.arguments);
    assert.deepEqual(explicit.arguments, defaults.arguments);
  });

  test(`${Adapter.name} keeps custom options alongside undefined ones`, async (t) => {
    const fetch = t.mock.method(globalThis, "fetch", async () =>
      Response.json({})
    );
    const adapter = new Adapter({
      baseUrl: "https://example.org/custom/",
      headers: { "X-Test": "value" },
      model: undefined,
      tasks: { chat: { model: "custom-model" } },
    });
    await adapter.sendPrompt({ history: [] }, "hello");
    const [url, options] = fetch.mock.calls[0].arguments;
    assert.ok(url.startsWith("https://example.org/custom/"));
    assert.equal(options.headers["X-Test"], "value");
    if (Adapter === GeminiAdapter) {
      assert.ok(url.includes("/models/custom-model:"));
    } else {
      assert.equal(JSON.parse(options.body).model, "custom-model");
    }
  });
}
