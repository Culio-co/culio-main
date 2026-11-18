import { Mastra } from "@mastra/core"
import { agentPreview } from "./agents/agent-preview"

export const mastra = new Mastra({ agents: { agentPreview }, logger: false })
