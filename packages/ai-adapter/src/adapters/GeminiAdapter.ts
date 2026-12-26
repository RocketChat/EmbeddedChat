import { LayoutBlock } from "@rocket.chat/ui-kit";
import { BaseAIAdapter } from "../BaseAIAdapter";
import { AIContext, AIResponse, AITaskConfigs } from "../types";

interface GeminiConfig {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  headers?: Record<string, string>;
  assistantUsername?: string;
  tasks?: AITaskConfigs;
}

export class GeminiAdapter extends BaseAIAdapter {
  name = "Gemini";
  private config: Required<GeminiConfig>;

  constructor(config: GeminiConfig) {
    super();
    this.config = {
      apiKey: "",
      model: "gemini-2.0-flash",
      baseUrl: "https://generativelanguage.googleapis.com",
      headers: {},
      assistantUsername: "",
      tasks: {},
      ...config,
    };
  }

  private endpoint(model: string) {
    const base = this.config.baseUrl.replace(/\/$/, "");
    return `${base}/v1beta/models/${model}:generateContent`;
  }

  private getHeaders(
    extraHeaders: Record<string, string> = {}
  ): Record<string, string> {
    const headers: Record<string, string> = {
      ...extraHeaders,
      ...this.config.headers,
    };

    if (this.config.apiKey) {
      headers["x-goog-api-key"] = this.config.apiKey;
    }

    return headers;
  }

  async sendPrompt(context: AIContext, message: string): Promise<AIResponse> {
    const task = this.config.tasks[context.metadata?.task ?? "chat"] ?? {};
    const history = context.history.slice(-10);
    const contents: Array<{
      role: "user" | "model";
      parts: Array<{ text: string }>;
    }> = [];

    for (const m of history) {
      const role =
        this.config.assistantUsername &&
        m.u.username === this.config.assistantUsername
          ? "model"
          : "user";
      const text = `${m.u.username}: ${m.msg}`;

      const lastContent = contents[contents.length - 1];
      if (lastContent && lastContent.role === role) {
        lastContent.parts[0].text += `\n${text}`;
      } else {
        contents.push({
          role,
          parts: [{ text }],
        });
      }
    }

    const currentRole = "user";
    const lastContent = contents[contents.length - 1];
    if (lastContent && lastContent.role === currentRole) {
      lastContent.parts[0].text += `\n${message}`;
    } else {
      contents.push({
        role: currentRole,
        parts: [{ text: message }],
      });
    }

    // Gemini rejects a conversation whose first turn is a model turn, which
    // happens whenever the history window starts with an assistant message.
    // The current message is appended first, so slicing from the first user
    // turn always leaves a payload that starts on a user turn.
    const firstUserTurn = contents.findIndex((c) => c.role === "user");
    const payloadContents =
      firstUserTurn > 0 ? contents.slice(firstUserTurn) : contents;

    const res = await fetch(this.endpoint(task.model ?? this.config.model), {
      method: "POST",
      headers: this.getHeaders({
        "Content-Type": "application/json",
      }),
      body: JSON.stringify({
        contents: payloadContents,
        ...(task.systemPrompt && {
          systemInstruction: {
            parts: [{ text: task.systemPrompt }],
          },
        }),
        ...((task.temperature !== undefined ||
          task.maxTokens !== undefined) && {
          generationConfig: {
            ...(task.temperature !== undefined && {
              temperature: task.temperature,
            }),
            ...(task.maxTokens !== undefined && {
              maxOutputTokens: task.maxTokens,
            }),
          },
        }),
      }),
    });

    if (!res.ok) {
      throw new Error(`Gemini API error: ${res.status}`);
    }

    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    return { text };
  }

  async generateUIBlocks(
    prompt: string,
    existingBlocks?: LayoutBlock[]
  ): Promise<{ blocks: LayoutBlock[]; componentType: string }> {
    throw new Error("generateUIBlocks not implemented for Gemini adapter");
  }

  async isAvailable(): Promise<boolean> {
    try {
      const base = this.config.baseUrl.replace(/\/$/, "");
      const res = await fetch(`${base}/v1beta/models`, {
        headers: this.getHeaders(),
      });
      return res.ok;
    } catch {
      return false;
    }
  }
}
