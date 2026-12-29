import { LayoutBlock } from "@rocket.chat/ui-kit";
import { BaseAIAdapter } from "../BaseAIAdapter";
import { AIContext, AIResponse, AITaskConfigs } from "../types";
import {
  UI_KIT_GENERATION_SYSTEM_PROMPT,
  UI_KIT_JSON_SCHEMA,
  validateAndExtractBlocks,
} from "../utils/validation";

interface GeminiConfig {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  headers?: Record<string, string>;
  assistantUsername?: string;
  tasks?: AITaskConfigs;
}

/**
 * Gemini ignores `const` in response schemas, so replace it with the
 * equivalent single-value `enum`. Returns a copy; the input is not modified.
 */
const constToEnum = (node: unknown): unknown => {
  if (Array.isArray(node)) return node.map(constToEnum);
  if (!node || typeof node !== "object") return node;

  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === "const") out.enum = [value];
    else out[key] = constToEnum(value);
  }
  return out;
};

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
    const keyParam = this.config.apiKey ? `?key=${this.config.apiKey}` : "";
    const base = this.config.baseUrl.replace(/\/$/, "");
    return `${base}/v1beta/models/${model}:generateContent${keyParam}`;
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
      headers: {
        "Content-Type": "application/json",
        ...this.config.headers,
      },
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
    const res = await fetch(this.endpoint(this.config.model), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...this.config.headers,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: UI_KIT_GENERATION_SYSTEM_PROMPT }],
        },
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Prompt: "${prompt}"\n\nExisting Blocks:\n${JSON.stringify(
                  existingBlocks ?? []
                )}`,
              },
            ],
          },
        ],
        generationConfig: {
          responseFormat: {
            text: {
              mimeType: "APPLICATION_JSON",
              schema: constToEnum(UI_KIT_JSON_SCHEMA),
            },
          },
        },
      }),
    });

    if (!res.ok) {
      throw new Error(`Gemini API error: ${res.status}`);
    }

    const data = await res.json();
    const parts: Array<{ text?: string }> =
      data.candidates?.[0]?.content?.parts ?? [];
    return validateAndExtractBlocks(
      parts.map((part) => part.text ?? "").join("")
    );
  }

  async isAvailable(): Promise<boolean> {
    try {
      const keyParam = this.config.apiKey ? `?key=${this.config.apiKey}` : "";
      const base = this.config.baseUrl.replace(/\/$/, "");
      const res = await fetch(`${base}/v1beta/models${keyParam}`, {
        headers: this.config.headers,
      });
      return res.ok;
    } catch {
      return false;
    }
  }
}
