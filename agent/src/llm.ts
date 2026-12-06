/**
 * Talks to any OpenAI-compatible server: Ollama locally, vLLM on AWS.
 * Only the base URL and model settings vary between providers.
 */

import { env } from "./env.js";
import type { ChatMessage } from "./types.js";

export const llmInfo = { baseUrl: env.llmBaseUrl, model: env.llmModel };

export async function* streamChat(
  messages: ChatMessage[],
  signal?: AbortSignal,
): AsyncGenerator<string> {
  const res = await fetch(`${env.llmBaseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.llmApiKey}`,
    },
    body: JSON.stringify({
      model: env.llmModel,
      messages,
      stream: true,
      temperature: env.llmTemperature,
      max_tokens: env.llmMaxTokens,
    }),
    signal,
  });
  if (!res.ok || !res.body) {
    throw new Error(
      `LLM server returned ${res.status}: ${(await res.text()).slice(0, 300)}`,
    );
  }

  /** Server-sent events end with a `data: [DONE]` line. */
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(chunk, { stream: true });
    let newline: number;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") return;
      try {
        const delta = JSON.parse(data).choices?.[0]?.delta?.content;
        if (delta) yield delta as string;
      } catch {
        /** Ignore keep-alive or partial JSON lines. */
      }
    }
  }
}
