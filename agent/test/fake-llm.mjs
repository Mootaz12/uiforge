/**
 * Fake OpenAI-compatible server for testing the agent without a real model.
 * The first attempt of every turn is invalid Express; the retry is valid.
 */
import { createServer } from "node:http";

const PORT = Number(process.env.FAKE_PORT ?? 18080);

function reply(messages) {
  const system = messages[0].content;
  const surface = /surfaceId "(turn_\d+)"/.exec(system)?.[1] ?? "turn_x";
  const last = messages[messages.length - 1].content;
  const retrying = last.startsWith("Validation failed");
  const isAction = messages.some(
    (m) => m.role === "user" && m.content.startsWith("The user triggered"),
  );
  if (!retrying && !process.env.NO_BAD_FIRST) {
    return `<a2ui>\nsurface("${surface}")\nroot = Nonexistent("oops")\n</a2ui>`;
  }
  if (isAction) {
    return `<a2ui>\nsurface("${surface}")\nroot = Card(col)\ncol = Column([t])\nt = Text("You asked for more detail. Here it is.")\n</a2ui>`;
  }
  return `<a2ui>
surface("${surface}")
title = Text("Nginx")
body = Text("A web server and reverse proxy.")
label = Text("Learn more")
more = Button(label, "primary", Event("learn_more", {topic: "nginx"}))
col = Column([title, body, more])
root = Card(col)
</a2ui>`;
}

createServer(async (req, res) => {
  if (req.method !== "POST" || !req.url.endsWith("/chat/completions"))
    return res.writeHead(404).end();
  let body = "";
  for await (const c of req) body += c;
  const { messages } = JSON.parse(body);
  const text = reply(messages);
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  for (let i = 0; i < text.length; i += 12) {
    res.write(
      `data: ${JSON.stringify({ choices: [{ delta: { content: text.slice(i, i + 12) } }] })}\n\n`,
    );
  }
  res.write("data: [DONE]\n\n");
  res.end();
}).listen(PORT, () => console.log(`fake llm on :${PORT}`));
