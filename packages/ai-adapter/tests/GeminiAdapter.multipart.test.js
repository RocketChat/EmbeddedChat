import assert from "node:assert/strict";
import { test } from "node:test";
import { GeminiAdapter } from "../dist/index.mjs";

const context = { roomId: "room", userId: "user", history: [] };

async function sendResponse(t, response) {
  t.mock.method(globalThis, "fetch", async () => Response.json(response));
  const adapter = new GeminiAdapter({ model: "gemini-2.5-flash" });
  return adapter.sendPrompt(context, "Summarize the discussion.");
}

test("GeminiAdapter returns all text parts in order", async (t) => {
  const result = await sendResponse(t, {
    candidates: [
      {
        content: {
          parts: [
            { text: "The meeting is at 10 AM. " },
            { text: "Bring the notes.\n" },
            { text: "See you there." },
          ],
        },
      },
    ],
  });

  assert.equal(
    result.text,
    "The meeting is at 10 AM. Bring the notes.\nSee you there."
  );
});

test("GeminiAdapter skips parts without text", async (t) => {
  const result = await sendResponse(t, {
    candidates: [
      {
        content: {
          parts: [
            { inlineData: { mimeType: "image/png", data: "AA==" } },
            { text: "Here is the answer." },
          ],
        },
      },
    ],
  });

  assert.equal(result.text, "Here is the answer.");
});

test("GeminiAdapter preserves single-part responses", async (t) => {
  const result = await sendResponse(t, {
    candidates: [{ content: { parts: [{ text: "Hello!" }] } }],
  });

  assert.equal(result.text, "Hello!");
});

test("GeminiAdapter handles responses without text", async (t) => {
  const result = await sendResponse(t, { candidates: [] });

  assert.equal(result.text, "");
});
