import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { UiAgent } from "./agent.js";
import { AGENT_CONSTANTS } from "./constants.js";
import { env } from "./env.js";
import { llmInfo } from "./llm.js";
import type { AgentRequest } from "./types.js";

const agent = new UiAgent();

async function readJson(req: IncomingMessage): Promise<AgentRequest> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > AGENT_CONSTANTS.maxRequestBodySize)
      throw new Error("Request body too large");
    chunks.push(buf);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as AgentRequest;
}

createServer(async (req: IncomingMessage, res: ServerResponse) => {
  if (req.method === "GET" && req.url === "/health") {
    res
      .writeHead(200, { "Content-Type": "application/json" })
      .end(JSON.stringify({ ok: true, ...llmInfo }));
    return;
  }
  if (req.method !== "POST" || req.url !== "/api/agent") {
    res.writeHead(404).end();
    return;
  }

  const abort = new AbortController();
  /** Abort model generation when the client disconnects. */
  res.on("close", () => abort.abort());

  try {
    const body = await readJson(req);
    const sessionId = body.sessionId ?? "default";
    const events = body.message
      ? agent.handleRendererMessage(sessionId, body.message, abort.signal)
      : agent.runTurn(
          sessionId,
          String(body.prompt ?? "").slice(0, AGENT_CONSTANTS.maxPromptLength),
          abort.signal,
        );

    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      /** Prevent proxies from buffering the SSE response. */
      "X-Accel-Buffering": "no",
    });
    for await (const msg of events)
      res.write(`data: ${JSON.stringify(msg)}\n\n`);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.write(JSON.stringify({ error: String(err) }));
    }
  } finally {
    res.end();
  }
}).listen(env.port, () =>
  console.log(
    `uiforge agent on :${env.port}  (${llmInfo.model} @ ${llmInfo.baseUrl})`,
  ),
);
