import "dotenv/config";

export const env = {
  port: Number(process.env.PORT ?? 8080),
  llmBaseUrl: process.env.LLM_BASE_URL ?? "http://localhost:8000/v1",
  llmModel: process.env.LLM_MODEL ?? "Qwen/Qwen2.5-3B-Instruct",
  llmApiKey: process.env.LLM_API_KEY ?? "not-needed",
  llmTemperature: Number(process.env.LLM_TEMPERATURE ?? 0.2),
  llmMaxTokens: Number(process.env.LLM_MAX_TOKENS ?? 2048),
  a2uiComponents: (process.env.A2UI_COMPONENTS ?? "")
    .split(",")
    .map((component) => component.trim())
    .filter(Boolean),
  a2uiStream: process.env.A2UI_STREAM === "true",
  a2uiMaxRetries: Number(process.env.A2UI_MAX_RETRIES ?? 2),
};
