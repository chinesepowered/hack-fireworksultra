import os from "node:os";
import path from "node:path";
import { execa } from "execa";
import OpenAI from "openai";
import { OPUS_5_5_PRICING, type LlmTurn } from "../types.js";
import { EventBus } from "../util/eventbus.js";

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type ChatRequest = {
  messages: ChatMessage[];
  maxTokens?: number;
  temperature?: number;
  signal?: AbortSignal;
  streamToken?: (chunk: string, kind: "thinking" | "text") => void;
};

export type ChatResult = {
  text: string;
  thinking: string;
  turn: LlmTurn;
};

const DEFAULT_BASE_URL = "https://api.fireworks.ai/inference/v1";

export class MissingApiKeyError extends Error {
  constructor() {
    super(
      "No Fireworks API key found. Set FIREWORKS_API_KEY (see .env.example), or sign in with `nexus login` so Capy can reuse the stored key.",
    );
  }
}

export async function resolveApiKey(explicit?: string): Promise<string> {
  if (explicit) return explicit;
  const fromEnv = process.env.FIREWORKS_API_KEY;
  if (fromEnv) return fromEnv;
  const fromNexus = await readNexusStoredKey();
  if (fromNexus) return fromNexus;
  throw new MissingApiKeyError();
}

async function readNexusStoredKey(): Promise<string | undefined> {
  try {
    const helper = path.join(
      os.homedir(),
      ".nexus",
      "cli",
      "packages",
      "setup-cli",
      "bin",
      "nexus-key-export.mjs",
    );
    const result = await execa(
      process.execPath,
      [helper, "--home", os.homedir(), "key", "export", "--stored-only"],
      { timeout: 15_000, reject: false },
    );
    const key = result.stdout?.trim();
    return key && key.startsWith("fw_") ? key : undefined;
  } catch {
    return undefined;
  }
}

export class NexusAutoClient {
  private client: OpenAI;
  readonly events = new EventBus<LlmTurn>();

  constructor(apiKey: string, baseUrl = process.env.FIREWORKS_BASE_URL || DEFAULT_BASE_URL) {
    this.client = new OpenAI({
      apiKey,
      baseURL: baseUrl,
      defaultHeaders: {
        // Keep Nexus Auto on Fireworks-hosted open-weight models only.
        "x-nexus-providers": "fireworks",
        "HTTP-Referer": "capy/0.1.0",
        "X-Title": "Capy",
      },
      timeout: 300_000,
      maxRetries: 0,
    });
  }

  async chat(request: ChatRequest, meta: { kind: LlmTurn["kind"]; file?: string }): Promise<ChatResult> {
    const startedAt = Date.now();
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await this.chatOnce(request, meta, startedAt);
      } catch (error) {
        lastError = error;
        const status = (error as { status?: number }).status;
        const retryable = !status || status === 429 || status >= 500;
        if (!retryable || attempt === 2) break;
        const delay = [1000, 4000][attempt] ?? 10_000;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
    const turn: LlmTurn = {
      kind: meta.kind,
      file: meta.file,
      servedModel: "auto",
      latencyMs: Date.now() - startedAt,
      promptTokens: 0,
      completionTokens: 0,
      cachedTokens: 0,
      costUsd: 0,
      estimatedOpusCostUsd: 0,
      status: "error",
      detail: errorMessage(lastError),
    };
    this.events.emit(turn);
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }

  private async chatOnce(
    request: ChatRequest,
    meta: { kind: LlmTurn["kind"]; file?: string },
    startedAt: number,
  ): Promise<ChatResult> {
    const stream = await this.client.chat.completions.create(
      {
        model: "auto",
        messages: request.messages,
        stream: true,
        stream_options: { include_usage: true },
        max_tokens: request.maxTokens ?? 16384,
        temperature: request.temperature ?? 0.2,
      },
      { signal: request.signal },
    );

    let text = "";
    let thinking = "";
    let servedModel = "auto";
    let usage = {
      promptTokens: 0,
      completionTokens: 0,
      cachedTokens: 0,
      costUsd: 0,
      uncachedInputUsd: 0,
      cacheReadUsd: 0,
      outputUsd: 0,
    };

    for await (const chunk of stream) {
      if (chunk.model) servedModel = chunk.model;
      const delta = chunk.choices?.[0]?.delta as
        | { content?: string | null; reasoning_content?: string | null }
        | undefined;
      if (delta?.reasoning_content) {
        thinking += delta.reasoning_content;
        request.streamToken?.(delta.reasoning_content, "thinking");
      }
      if (delta?.content) {
        text += delta.content;
        request.streamToken?.(delta.content, "text");
      }
      if (chunk.usage) {
        const details = chunk.usage as unknown as {
          prompt_tokens_details?: { cached_tokens?: number };
          cost?: number;
          cost_details?: { uncached_input?: number; cache_read?: number; output?: number };
        };
        usage = {
          promptTokens: chunk.usage.prompt_tokens ?? 0,
          completionTokens: chunk.usage.completion_tokens ?? 0,
          cachedTokens: details.prompt_tokens_details?.cached_tokens ?? 0,
          costUsd: details.cost ?? 0,
          uncachedInputUsd: details.cost_details?.uncached_input ?? 0,
          cacheReadUsd: details.cost_details?.cache_read ?? 0,
          outputUsd: details.cost_details?.output ?? 0,
        };
      }
    }

    const estimatedOpusCostUsd = estimateOpusCost(
      usage.promptTokens,
      usage.cachedTokens,
      usage.completionTokens,
    );
    const turn: LlmTurn = {
      kind: meta.kind,
      file: meta.file,
      servedModel,
      latencyMs: Date.now() - startedAt,
      promptTokens: usage.promptTokens,
      completionTokens: usage.completionTokens,
      cachedTokens: usage.cachedTokens,
      costUsd: usage.costUsd,
      estimatedOpusCostUsd,
      status: "ok",
    };
    this.events.emit(turn);
    return { text, thinking, turn };
  }
}

export function estimateOpusCost(
  promptTokens: number,
  cachedTokens: number,
  completionTokens: number,
): number {
  const uncached = Math.max(0, promptTokens - cachedTokens);
  return (
    (uncached / 1_000_000) * OPUS_5_5_PRICING.inputPerMillion +
    (cachedTokens / 1_000_000) * OPUS_5_5_PRICING.cachedInputPerMillion +
    (completionTokens / 1_000_000) * OPUS_5_5_PRICING.outputPerMillion
  );
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
