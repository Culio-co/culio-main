import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { POST } from "@/app/api/onboarding/agent-preview/route"
import { industries, subcategoryMaxLength } from "@/components/onboarding/industry-design"

const mocks = vi.hoisted(() => ({
    fetchAuthMutation: vi.fn(),
    stream: vi.fn(),
}))

vi.mock("@/lib/auth-server", () => ({
    isAuthenticated: async () => true,
    fetchAuthQuery: async () => ({ emailVerified: true }),
    fetchAuthMutation: mocks.fetchAuthMutation,
}))
vi.mock("@/mastra", () => ({ mastra: { getAgent: () => ({ stream: mocks.stream }) } }))
vi.mock("@/mastra/agents/agent-preview", () => ({ agentPreviewModel: "test-model" }))

function preview(category: string, subcategory: string) {
    return POST(new Request("http://localhost/api/onboarding/agent-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            agent: { name: "Culio", style: "Professional", capabilities: [industries[category].capabilities[0][0]] },
            category,
            subcategory,
            messages: [{ role: "user", text: "What does this business do?" }],
        }),
    }))
}

beforeEach(() => {
    vi.resetAllMocks()
    vi.stubEnv("OPENROUTER_API_KEY", "test-only-key")
    mocks.fetchAuthMutation.mockResolvedValue({ status: "ok", business: { country: "GH" } })
})

afterEach(() => vi.unstubAllEnvs())

test("passes the custom Other subcategory through to the agent preview", async () => {
    mocks.stream.mockResolvedValue({
        fullStream: new ReadableStream({
            start(controller) {
                controller.enqueue({ type: "text-delta", payload: { text: "We groom pets." } })
                controller.enqueue({ type: "finish", payload: { stepResult: { reason: "stop" } } })
                controller.close()
            },
        }),
    })

    const response = await preview("Other", "  Pet grooming  ")
    expect(response.status).toBe(200)
    expect(await response.text()).toContain('{"type":"done"}')
    const [, options] = mocks.stream.mock.calls[0]
    expect(JSON.parse(options.system.split("\n")[1])).toMatchObject({ category: "Other", subcategory: "Pet grooming" })
})

test("rejects custom text in preset categories and overlong Other subcategories", async () => {
    expect((await preview("Retail", "Pet grooming")).status).toBe(400)
    expect((await preview("Other", "x".repeat(subcategoryMaxLength + 1))).status).toBe(400)
    expect(mocks.fetchAuthMutation).not.toHaveBeenCalled()
})
