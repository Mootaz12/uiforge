import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const agentUrl = process.env.VITE_AGENT_URL ?? "http://localhost:8080";

export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": agentUrl } },
  preview: { proxy: { "/api": agentUrl } },
});
