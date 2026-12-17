import { renderMarkdown } from "@a2ui/markdown-it";
import type { ReactCatalogComponent } from "@a2ui/react";
import {
  type ActionPayload,
  MessageProcessor,
  basicCatalog,
  injectBasicCatalogStyles,
  setMarkdownRenderer,
} from "@a2ui/web_core/v1_0";

injectBasicCatalogStyles();
setMarkdownRenderer(renderMarkdown);

type Listener = () => void;

/** One conversation: one MessageProcessor, so the agent can update any earlier surface by id. */
export class AgentSession {
  readonly sessionId = crypto.randomUUID();
  /** Label shown above each turn's surface: index 0 is turn_1. */
  readonly labels: string[] = [];
  busy = false;
  error: string | null = null;

  private listeners = new Set<Listener>();

  readonly processor = new MessageProcessor<ReactCatalogComponent>(
    [basicCatalog],
    // A click on a button/choice becomes an `action` message back to the agent.
    (action: ActionPayload) => {
      this.labels.push(`Action: ${action.name}`);
      void this.send({ message: { version: "1.0", action } });
    },
  );

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  async ask(prompt: string): Promise<void> {
    this.labels.push(prompt);
    await this.send({ prompt });
  }

  private async send(body: Record<string, unknown>): Promise<void> {
    this.busy = true;
    this.error = null;
    this.notify();
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: this.sessionId, ...body }),
      });
      if (!res.ok || !res.body) throw new Error(`Agent returned ${res.status}`);

      // Server-sent events: each `data:` line is one A2UI message, rendered as soon as it arrives.
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      const processEvent = async (event: string) => {
        const data = event
          .replace(/\r/g, "")
          .split("\n")
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trimStart())
          .join("\n")
          .trim();
        if (!data) return;

        const message = JSON.parse(data);
        if (!message || typeof message !== "object" || !message.version) {
          throw new Error("Agent returned an invalid A2UI message.");
        }
        await this.processor.processMessagesAsync([message]);
      };

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let end: number;
        while ((end = buffer.search(/\r?\n\r?\n/)) >= 0) {
          const event = buffer.slice(0, end);
          buffer = buffer.slice(end).replace(/^\r?\n\r?\n/, "");
          await processEvent(event);
        }
      }

      buffer += decoder.decode();
      if (buffer.trim()) await processEvent(buffer);
    } catch (err) {
      this.error = err instanceof Error ? err.message : String(err);
    } finally {
      this.busy = false;
      this.notify();
    }
  }
}
