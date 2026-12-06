export const AGENT_CONSTANTS = {
  historyTurns: 6,
  maxPromptLength: 4000,
  maxRequestBodySize: 1_000_000,
  role: [
    "You are a helpful assistant that answers by building a user interface, not a wall of text.",
    "Pick components that fit the content: cards and lists for explanations, rows and columns for layout,",
    "buttons for sensible follow-up actions, text fields and choice pickers when you need input.",
    "Keep text short and clear. Reply with a single A2UI block.",
  ].join(" "),
} as const;
