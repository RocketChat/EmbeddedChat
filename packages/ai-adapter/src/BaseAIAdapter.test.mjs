import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { BaseAIAdapter } from "./BaseAIAdapter.ts";

class StubAIAdapter extends BaseAIAdapter {
  name = "stub";
  #response;

  constructor(response) {
    super();
    this.#response = response;
  }

  async sendPrompt() {
    return this.#response;
  }

  async generateUIBlocks() {
    return { blocks: [], componentType: "section" };
  }

  async isAvailable() {
    return true;
  }
}

describe("BaseAIAdapter.getSuggestions (#1635)", () => {
  it("preserves leading decimals, negative numbers, and version numbers in response.text", async () => {
    const adapter = new StubAIAdapter({
      text: "3.5 hours works.\n-5°C tomorrow.\n1.2.3 is live.",
    });

    const result = await adapter.getSuggestions([]);
    assert.deepEqual(result, [
      "3.5 hours works.",
      "-5°C tomorrow.",
      "1.2.3 is live.",
    ]);
  });

  it("preserves leading -.5 and numbers in response.suggestions", async () => {
    const adapter = new StubAIAdapter({
      text: "",
      suggestions: ["-.5 is too low.", "-10 points", "10.0.0.1 is online."],
    });

    const result = await adapter.getSuggestions([]);
    assert.deepEqual(result, [
      "-.5 is too low.",
      "-10 points",
      "10.0.0.1 is online.",
    ]);
  });

  it("still strips genuine list markers and empty markers while preserving numbers", async () => {
    const adapter = new StubAIAdapter({
      text: "",
      suggestions: [
        "-",
        "1.",
        "1. First item",
        "2) -5°C tomorrow.",
        "- 3.5 hours works.",
      ],
    });

    const result = await adapter.getSuggestions([]);

    assert.deepEqual(result, [
      "First item",
      "-5°C tomorrow.",
      "3.5 hours works.",
    ]);
  });

  it("still strips list markers not followed by whitespace when not numeric", async () => {
    const adapter = new StubAIAdapter({
      text: "",
      suggestions: ["1)Sure", "2.Ready", "-Thanks"],
    });

    const result = await adapter.getSuggestions([]);
    assert.deepEqual(result, ["Sure", "Ready", "Thanks"]);
  });

  it("strips non-minus bullets before numbers while keeping negative numbers", async () => {
    const adapter = new StubAIAdapter({
      text: "",
      suggestions: ["•3.5 hours", "*5 items", "-3.5 hours"],
    });

    const result = await adapter.getSuggestions([]);
    assert.deepEqual(result, ["3.5 hours", "5 items", "-3.5 hours"]);
  });

  it("strips participant prefixes while preserving colons in times and URLs", async () => {
    const adapter = new StubAIAdapter({
      text: "",
      suggestions: [
        "alice: 10:30 works at https://example.com",
        "OTHER PARTICIPANT: 1.2.3 is live.",
      ],
    });

    const result = await adapter.getSuggestions([
      {
        _id: "m1",
        msg: "hi",
        u: { _id: "u1", username: "alice", name: "Alice" },
        ts: new Date(),
      },
    ]);

    assert.deepEqual(result, [
      "10:30 works at https://example.com",
      "1.2.3 is live.",
    ]);
  });
});
