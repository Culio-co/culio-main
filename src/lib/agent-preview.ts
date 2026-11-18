export const agentPreviewStyles = ["Friendly and helpful", "Professional", "Warm and casual"] as const
export const agentPreviewHistoryLimit = 9
export const agentPreviewMessageLimit = 2000

export type AgentPreviewMessage = { role: "user" | "agent"; text: string }
export type AgentPreviewEvent =
    | { type: "delta"; text: string }
    | { type: "done" }
    | { type: "error"; message: string }
