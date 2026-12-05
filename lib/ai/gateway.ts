/**
 * Vercel AI Gateway client for the seven models.
 * All LLM calls in digimark101.com should go through this.
 * Uses the AI SDK. Falls back gracefully if the key is missing.
 */

import { generateText, streamText } from "ai"
import { gateway } from "@ai-sdk/gateway"

const GATEWAY_KEY = process.env.AI_GATEWAY_API_KEY

export function gatewayAvailable() {
  return Boolean(GATEWAY_KEY || process.env.VERCEL_OIDC_TOKEN)
}

export async function callModel(input: {
  modelId: string // e.g. "openai/gpt-4o" or from SEVEN_MODELS
  system?: string
  prompt: string
  tools?: unknown[]
  maxTokens?: number
}) {
  if (!gatewayAvailable()) {
    return { ok: false as const, reason: "missing_gateway" as const, text: "" }
  }

  try {
    const result = await generateText({
      model: gateway(input.modelId),
      system: input.system,
      prompt: input.prompt,
      maxTokens: input.maxTokens ?? 1024,
    })
    return { ok: true as const, text: result.text, usage: result.usage }
  } catch (err) {
    return { ok: false as const, reason: "failed" as const, text: "", error: String(err) }
  }
}

export async function streamModel(input: {
  modelId: string
  system?: string
  prompt: string
}) {
  if (!gatewayAvailable()) {
    return { ok: false as const, reason: "missing_gateway" as const }
  }

  const result = streamText({
    model: gateway(input.modelId),
    system: input.system,
    prompt: input.prompt,
  })

  return { ok: true as const, stream: result }
}
