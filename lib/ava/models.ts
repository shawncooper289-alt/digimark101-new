/**
 * The seven AI models inside digimark101.com.
 * Ava Skye is the lead (smartest). All calls go through Vercel AI Gateway.
 * Specialists report only to Ava. Temporal owns completion.
 */

export const SEVEN_MODELS = [
  {
    id: "ava",
    name: "Ava Skye",
    role: "Lead Orchestrator",
    gatewayModel: process.env.AVA_MODEL || "openai/gpt-4o",
    description: "Diagnoses, delegates, reviews, and sees every play to completion. Only client-facing model.",
  },
  {
    id: "research",
    name: "Research Agent",
    role: "Research",
    gatewayModel: process.env.RESEARCH_MODEL || "openai/gpt-4o-mini",
    description: "ICP, competitors, demand validation, language mining.",
  },
  {
    id: "copy",
    name: "Copy Agent",
    role: "Copy",
    gatewayModel: process.env.COPY_MODEL || "anthropic/claude-3.5-sonnet",
    description: "Offers, hooks, page copy, scripts. Two-pass quality.",
  },
  {
    id: "pages",
    name: "Pages & Funnel Agent",
    role: "Pages",
    gatewayModel: process.env.PAGES_MODEL || "openai/gpt-4o",
    description: "Landing pages, site structure, checkout, delivery sentence.",
  },
  {
    id: "email",
    name: "Email & Outreach Agent",
    role: "Email & Outreach",
    gatewayModel: process.env.EMAIL_MODEL || "anthropic/claude-3.5-sonnet",
    description: "Sequences, follow-up systems, warm/cold conversation drafts.",
  },
  {
    id: "social",
    name: "Social & Content Agent",
    role: "Social & Content",
    gatewayModel: process.env.SOCIAL_MODEL || "anthropic/claude-3.5-sonnet",
    description: "Social posts, YouTube packages, content calendars.",
  },
  {
    id: "qa",
    name: "Analytics & QA Agent",
    role: "Analytics & QA",
    gatewayModel: process.env.QA_MODEL || "openai/gpt-4o",
    description: "Specificity test, awareness match, metrics, scoreboard, fake-proof scan.",
  },
] as const

export type ModelId = (typeof SEVEN_MODELS)[number]["id"]

export function modelById(id: ModelId) {
  return SEVEN_MODELS.find((m) => m.id === id) ?? SEVEN_MODELS[0]
}

export const AVA_MODEL = modelById("ava")
