import {
  A2uiError,
  A2uiGenerator,
  type AgentToRendererMessage,
  CatalogConfig,
  ComponentPruningTransformer,
  ExpressFormatFactory,
  RendererState,
  type RendererToAgentMessage,
  RendererToAgentMessageProcessor,
} from "@a2ui/agent";
import { basicCatalog } from "@a2ui/web_core/v1_0";
import { AGENT_CONSTANTS } from "./constants.js";
import { env } from "./env.js";
import { streamChat } from "./llm.js";
import { ChatRole, type ChatMessage, type Session } from "./types.js";

export class UiAgent {
  readonly catalogs = [basicCatalog];
  readonly generator = new A2uiGenerator(
    [
      new CatalogConfig(
        basicCatalog,
        env.a2uiComponents.length
          ? [new ComponentPruningTransformer(env.a2uiComponents)]
          : [],
      ),
    ],
    undefined,
    new ExpressFormatFactory(),
  );
  private readonly sessions = new Map<string, Session>();

  private session(sessionId: string): Session {
    let s = this.sessions.get(sessionId);
    if (!s) {
      s = { state: new RendererState(this.catalogs), history: [], turn: 0 };
      this.sessions.set(sessionId, s);
    }
    return s;
  }

  /** One model turn: user text (or a UI action) in, validated A2UI messages out. */
  async *runTurn(
    sessionId: string,
    userMessage: string,
    signal?: AbortSignal,
  ): AsyncGenerator<AgentToRendererMessage> {
    const session = this.session(sessionId);
    session.turn += 1;
    const surfaceId = `turn_${session.turn}`;

    const processor = this.generator.createProcessor(
      { "1.0": { supportedCatalogIds: this.catalogs.map((c) => c.id) } },
      undefined,
      { state: session.state },
    );
    const systemPrompt = [
      AGENT_CONSTANTS.role,
      `Use surfaceId "${surfaceId}" for this reply. To change a surface from an earlier turn instead, call surface("its_id", update=true).`,
      processor.promptSnippet,
    ].join("\n\n");

    const messages: ChatMessage[] = [
      { role: ChatRole.System, content: systemPrompt },
      ...session.history.slice(-AGENT_CONSTANTS.historyTurns * 2),
      { role: ChatRole.User, content: userMessage },
    ];

    let raw = "";
    try {
      if (env.a2uiStream) {
        const stream = processor.openStream();
        for await (const chunk of streamChat(messages, signal)) {
          raw += chunk;
          for (const part of stream.feed(chunk))
            if (part.type === "a2ui") yield* part.a2ui;
        }
        for (const part of stream.close())
          if (part.type === "a2ui") yield* part.a2ui;
      } else {
        let attempt = 0;
        for (;;) {
          raw = "";
          for await (const chunk of streamChat(messages, signal)) raw += chunk;
          raw = normalizeExpressResponse(raw);
          try {
            const out = processor
              .parseResponse(raw)
              .flatMap((p) => (p.type === "a2ui" ? p.a2ui : []));
            if (!out.length)
              throw new Error("The reply contained no <a2ui> block.");
            yield* out;
            break;
          } catch (err) {
            if (attempt >= env.a2uiMaxRetries) throw err;
            attempt += 1;
            const why = err instanceof Error ? err.message : String(err);
            messages.push(
              { role: ChatRole.Assistant, content: raw },
              {
                role: ChatRole.User,
                content: `Validation failed: ${why}\nReturn one complete <a2ui> block only. Use only this syntax pattern:\n<a2ui>\nsurface("turn_${session.turn}")\nroot = Card(child=Column([Text("Title"), Button(child=Text("Continue"), action=Event("continue"))]))\n</a2ui>\nUse double quotes, close every bracket, and assign root exactly once. Button always needs child=Text(...).`,
              },
            );
          }
        }
      }
      session.history.push(
        { role: ChatRole.User, content: userMessage },
        { role: ChatRole.Assistant, content: raw },
      );
    } catch (err) {
      if (signal?.aborted) return;
      const why =
        err instanceof A2uiError || err instanceof Error
          ? err.message
          : String(err);
      console.error(`[turn ${surfaceId}]`, why);
      yield textSurface(
        `${surfaceId}_fallback`,
        raw.trim() || `Sorry, I could not build a UI: ${why}`,
      );
    }
  }

  /** Messages coming back from the renderer: user actions go to the model, RPCs are answered directly. */
  async *handleRendererMessage(
    sessionId: string,
    message: RendererToAgentMessage | Record<string, unknown>,
    signal?: AbortSignal,
  ): AsyncGenerator<AgentToRendererMessage> {
    let modelTurn: AsyncIterable<AgentToRendererMessage> | undefined;
    const processor = new RendererToAgentMessageProcessor({
      catalogs: this.catalogs,
      onAction: (action) => {
        modelTurn = this.runTurn(
          sessionId,
          `The user triggered an action in the UI:\n${JSON.stringify(action)}\nRespond with a new or updated UI.`,
          signal,
        );
      },
      onError: (e) => console.error("Renderer error:", e.error),
    });
    const result = await processor.processMessage(message);
    yield* result.replies;
    if (modelTurn) yield* modelTurn;
  }
}

/**
 * Last resort when the model never produced valid A2UI.
 * Shows the plain-text reply in a Card surface.
 */
function textSurface(surfaceId: string, text: string): AgentToRendererMessage {
  return {
    version: "1.0",
    createSurface: {
      surfaceId,
      catalogId: basicCatalog.id,
      components: [
        { id: "root", component: "Card", child: "body" },
        { id: "body", component: "Text", text },
      ],
    },
  } as AgentToRendererMessage;
}

/**
 * Normalize the A2UI Express response, preserving the sentinel block.
 * This is used to ensure that the response can be parsed correctly by the processor.
 */
function normalizeExpressResponse(raw: string): string {
  let text = raw.trim();
  const open = text.indexOf("<a2ui>");
  const close = text.lastIndexOf("</a2ui>");
  if (open >= 0) {
    text = text.slice(
      open,
      close >= open ? close + "</a2ui>".length : undefined,
    );
  } else if (text.startsWith("```")) {
    text = text.replace(/^```(?:a2ui)?\s*/i, "").replace(/\s*```$/, "");
  }

  if (!/^\s*<a2ui>/i.test(text)) text = `<a2ui>${text}</a2ui>`;
  const body = text
    .slice("<a2ui>".length, text.length - "</a2ui>".length)
    .trim();
  if (/^root\s*=\s*/m.test(body)) return `<a2ui>${body}</a2ui>`;

  const surface = body.match(
    /^\s*(surface\([^\n]*\)|deleteSurface\([^\n]*\))/m,
  );
  if (surface) {
    const surfaceLine = surface[1];
    const remainder = body
      .slice(body.indexOf(surfaceLine) + surfaceLine.length)
      .replace(/^\s*root\s*=\s*/m, "")
      .replace(/^\s*[\r\n]+|[\r\n\s]+$/g, "");
    if (remainder) return `<a2ui>${surfaceLine}\nroot = ${remainder}</a2ui>`;
  }

  return `<a2ui>${body}</a2ui>`;
}
