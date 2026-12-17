# uiforge

A small Llama model that answers with interfaces. The model writes **A2UI Express**, the agent SDK compiles
and validates it into **A2UI v1.0** messages, and a React renderer draws them. Button clicks go back as
`action` messages and become the next model turn.

```
Browser (@a2ui/react renderer)  <--SSE-->  agent (@a2ui/agent, Node)  <--OpenAI API-->  Ollama (local) / vLLM (AWS)
```

## Run with Docker Compose

The Compose stack starts Ollama, waits for the configured model, starts the agent, and then the web interface:

```bash
docker compose up --build -d
```

Open <http://localhost:8080>. Ollama is published on host port `11434`.

The `llm` service uses `LLM_MODEL` from the shell or `.env` file and pulls that model automatically:

```bash
LLM_MODEL=llama3.2:3b docker compose up --build -d
```

The agent receives the same `LLM_MODEL` value and connects to Ollama at `http://llm:11434/v1`, so the model name stays synchronized across the Compose stack.

Useful commands:

```bash
# Inspect service and model startup
docker compose ps
docker compose logs -f llm agent web

# Verify or manually pull a model
docker compose exec llm ollama list
docker compose exec llm ollama pull llama3.2:3b

# Run a direct model check
docker compose exec llm ollama run llama3.2:3b "Respond with ready"

# Recreate after changing Compose or environment values
docker compose up --build -d

# Stop and remove containers, while preserving downloaded models
docker compose down

# Also remove the Ollama named volume and downloaded models
docker compose down -v
```

## Configuration (agent, environment variables)

| Variable           | Default                     | Meaning                                                                  |
| ------------------ | --------------------------- | ------------------------------------------------------------------------ |
| `LLM_BASE_URL`     | `http://localhost:11434/v1` | Any OpenAI-compatible server. For vLLM: `http://<host>:8000/v1`          |
| `LLM_MODEL`        | `llama3.2:3b`               | Model name as the server knows it                                        |
| `A2UI_COMPONENTS`  | all 18                      | Comma list to prune the catalog, e.g. `Card,Column,Row,Text,Button,List` |
| `A2UI_STREAM`      | `false`                     | `true` sends components progressively instead of validate-then-send      |
| `A2UI_MAX_RETRIES` | `2`                         | Validation retries in buffered mode                                      |

## Things to know

- The full basic catalog makes a system prompt of about 23,000 characters (roughly 6-7k tokens). Make sure the
  server's context window is larger than that. Ollama needs `OLLAMA_CONTEXT_LENGTH`; for vLLM set `--max-model-len`.
- A 1B model will struggle with the full catalog. Try 3B or larger, or prune with `A2UI_COMPONENTS`.
- If the model never produces valid A2UI, the agent shows its plain text in a card instead of failing.
- `agent/test/fake-llm.mjs` is an OpenAI-compatible fake that answers badly once, then correctly. It lets you test
  the whole pipeline without a model: `LLM_BASE_URL=http://localhost:18080/v1 npm run dev` in `agent/`.

## Versions

`@a2ui/agent` 0.3.0, `@a2ui/web_core` 0.17.0, `@a2ui/react` 0.17.0 (A2UI protocol v1.0). Check a2ui.org for newer releases.

## Run locally

1. Model server (Docker): `docker run -d --name llm -p 11434:11434 -e OLLAMA_CONTEXT_LENGTH=16384 -v ollama:/root/.ollama docker.io/ollama/ollama`, then `docker exec llm ollama pull llama3.2:3b`
2. Agent: `cd agent && npm install && npm run dev` (listens on :8080)
3. Web: `cd web && npm install && npm run dev` (open the printed URL, `/api` is proxied to the agent)
