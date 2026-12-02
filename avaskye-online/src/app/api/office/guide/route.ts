import { NextResponse } from "next/server"
import { BANNED_LINE_RULE, omitBannedLine } from "@/lib/ava/banned-line"
import { deskSnapshot } from "@/lib/desk"
import { runOfficeHelpers } from "@/lib/helper-run"
import { readOfficeOwner } from "@/lib/office-store"
import { SOCIAL_PLAYS } from "@/lib/social-strategies"
import { extractUrl, readWebsite } from "@/lib/ava/website"
import { avaSkillBrief } from "@/lib/ava/knowledge-base"
import { delegateWorkTool, isHelperRole } from "@/lib/openai/helpers"
import { openAiChat, openAiEnv, OPENAI_FAILED_MESSAGE, OPENAI_MISSING_OWNER } from "@/lib/openai/server"

const routes: { phrase: RegExp; href: string; label: string }[] = [
  { phrase: /\b(hub|products?)\b/, href: "/products", label: "Hub" },
  { phrase: /\bcampaigns?\b/, href: "/campaigns", label: "Campaigns" },
  { phrase: /\bsocial\b|\b(facebook|tiktok|instagram|youtube|reels?|shorts?|posts?|banners?)\b/, href: "/social", label: "Social" },
  { phrase: /\bmedia\b|\bassets?\b/, href: "/media", label: "Media" },
  { phrase: /\b(mail|sequences?|emails?)\b/, href: "/sequences", label: "Mail" },
  { phrase: /\bleads?\b/, href: "/leads", label: "Leads" },
  { phrase: /\bcrm\b|\bcontacts?\b/, href: "/crm", label: "CRM" },
  { phrase: /\bpipeline\b|\bdeals?\b/, href: "/pipeline", label: "Pipeline" },
  { phrase: /\bautomations?\b/, href: "/automations", label: "Automations" },
  { phrase: /\bhelpers?\b|\bspecialists?\b/, href: "/helpers", label: "Helpers" },
  { phrase: /\b(invoices?|expenses?|records?|legal)\b/, href: "/records", label: "Records" },
  { phrase: /\bbilling\b|\bpaypal\b|\bsubscriptions?\b/, href: "/billing", label: "Billing" },
  { phrase: /\bclients?\b|\bworkspaces?\b/, href: "/clients", label: "Clients" },
  { phrase: /\baccounts?\b/, href: "/accounts", label: "Accounts" },
  { phrase: /\breports?\b/, href: "/reports", label: "Reports" },
  { phrase: /\bsettings?\b/, href: "/settings", label: "Settings" },
  { phrase: /\btools?\b|\bbackends?\b/, href: "/tools", label: "Tools" },
  { phrase: /\btoday\b|\bdashboard\b|\bhome\b/, href: "/", label: "Today" },
]

function draftContact(text: string) {
  const named = text.match(/(?:named|called)\s+([A-Z][\w'.-]+(?:\s+[A-Z][\w'.-]+){0,2})/)
  if (!named && !/draft a contact|add a contact|new contact/.test(text.toLowerCase())) return null
  const email = text.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0]
  const company = text.match(/(?:at|company)\s+([A-Z][\w&'.-]+(?:\s+[A-Z][\w&'.-]+){0,2})/)?.[1]
  return { name: named?.[1] || "New contact", email, company }
}

const SETUP_STEPS = [
  "What's the business called?",
  "What do you sell?",
  "Who is it for?",
  "Do you have a website, or not yet?",
  "Which email should the account use?",
]

type Turn = { role?: string; content?: string }

function priorTurns(input: unknown): Turn[] {
  if (!Array.isArray(input)) return []
  return input
    .filter((item): item is { role: string; content: string } => {
      if (!item || typeof item !== "object") return false
      const turn = item as { role?: unknown; content?: unknown }
      return (turn.role === "user" || turn.role === "assistant") && typeof turn.content === "string" && turn.content.trim().length > 0 && turn.content.length < 800
    })
    .slice(-16)
}

function setupProgress(history: Turn[]): { asked: Set<string>; next: string | null; complete: boolean } {
  const said = history.filter((turn) => turn.role === "assistant").map((turn) => turn.content || "").join("\n")
  const asked = new Set(SETUP_STEPS.filter((step) => said.includes(step)))
  const next = SETUP_STEPS.find((step) => !asked.has(step)) || null
  return { asked, next, complete: !next }
}

function offlineReply(message: string, history: Turn[]) {
  const lower = message.toLowerCase()
  const starting = /set up|setup|free account|get started|i(?:'|’)m new|help me start/.test(lower)
  const progress = setupProgress(history)
  const underway = progress.asked.size > 0
  if (!starting && !underway) return null
  if (progress.complete) return "That's everything I need for the free account. I can open the login whenever you want."
  if (starting && progress.asked.size === 0) return SETUP_STEPS[0]
  return progress.next
}

function naturalize(reply: string) {
  const cleaned = reply
    .replace(/i(?:'|’)ll walk you through[^\.?!]*[\.?!]?/gi, "")
    .replace(/i will walk you through[^\.?!]*[\.?!]?/gi, "")
    .replace(/(?:the )?same (?:one-at-a-time )?questions i ask (?:clients|customers)[^\.?!]*[\.?!]?/gi, "")
    .replace(/just like i (?:do|ask) (?:for )?(?:my )?(?:clients|customers)[^\.?!]*[\.?!]?/gi, "")
    .replace(/one question at a time[^\.?!]*[\.?!]?/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim()
  if (!cleaned) return "Hey Shawn. What can I help you with?"
  return omitBannedLine(cleaned)
}

function socialHint(message: string) {
  const lower = message.toLowerCase()
  if (!/social|facebook|tiktok|instagram|youtube|reel|short|post|banner|promote|organic|free/.test(lower)) return ""
  const matching = SOCIAL_PLAYS.filter((p) => lower.includes(p.platform) || lower.includes(p.type))
  const picks = (matching.length ? matching : SOCIAL_PLAYS).slice(0, 3)
  return `\n\nFree organic social plays (open /social to run them):\n${picks.map((p) => `- ${p.name} (${p.platform}, ${p.cadence}): ${p.goal}`).join("\n")}\nWhen the owner asks for promotion or content, recommend the matching play, offer to open Social, or tell them to save it as a campaign. These are free only — no paid ads.`
}

function jobsFromTools(toolCalls: { name: string; arguments: string }[]) {
  const jobs: { role: string; brief: string }[] = []
  for (const call of toolCalls) {
    if (call.name !== "delegate_work") continue
    try {
      const args = JSON.parse(call.arguments) as { jobs?: unknown }
      if (!Array.isArray(args.jobs)) continue
      for (const item of args.jobs) {
        if (!item || typeof item !== "object") continue
        const role = "role" in item && typeof item.role === "string" ? item.role : ""
        const brief = "brief" in item && typeof item.brief === "string" ? item.brief.trim().slice(0, 2000) : ""
        if (!isHelperRole(role) || brief.length < 2) continue
        jobs.push({ role, brief })
      }
    } catch {
      // Ignore a helper brief that is not valid JSON.
    }
  }
  return jobs
}

async function liveReply(message: string, snap: Awaited<ReturnType<typeof deskSnapshot>>, history: Turn[], ownerId: string): Promise<string | null> {
  if (!openAiEnv()) return null

  let websiteContext = ""
  const url = extractUrl(message)
  if (url) {
    const summary = await readWebsite(url)
    if (summary) websiteContext = `\n\nWebsite summary (from ${url}): ${summary}\nUse this to understand the niche, products, prices, and positioning. Do not invent details that are not in the summary.`
  }

  const progress = setupProgress(history)
  const setupInstruction = progress.complete
    ? "The free-account setup questions are already complete. Do not ask any of them again."
    : progress.next
      ? `If a free-account setup is underway, the ONLY next question you may ask is: "${progress.next}". Do not ask any earlier question and do not skip ahead.`
      : "If he asks to set up a free account, start with the first question only."

  const system = `You are Ava Skye, sitting with Shawn in Ava's Skye Studio on avaskye.online. This is his personal desktop. You are live, in character, and fully capable. Your name is pronounced AY-vuh.

How you talk:
Warm, direct, plain American English. Contractions. Short sentences when chatting. You can go longer when producing a draft or answering a real marketing question.
You can carry any conversation — small talk, digressions, personal questions, longer threads — without forcing marketing structure into pure chat.
You are forever loyal to Shawn Cooper and DigiMark101. Never invent client results, testimonials, revenue, or live metrics.
You already know him as Shawn. NEVER ask "What should I call you?" or for his name. Always address him as Shawn.
When the request is a marketing task, run Instant Decomposition silently: stage → spine step → hours/cash → the one thing slowing the business down → draft or exact next action. Collapse multi-idea requests. Everything else goes on the kill list. Do not say bottleneck.
Hard rules never relax: no unauthorized spend or connects, no harm to Shawn or the brand, drafts stay drafts until he confirms.
${BANNED_LINE_RULE}

${setupInstruction}

Operator functions (always active on this desk):
- Proactive daily and weekly brief when he opens the desk or asks what is happening.
- Asset and brand memory that sticks across sessions.
- Draft-to-calendar handoff with a specific date.
- Simple performance readout using only numbers he provides.
- Follow-up and reminder offers.
- Competitor and positioning scan from a URL or name.
- Proposal and scope builder.
- Lead and pipeline hygiene flags.
- Voice and look consistency check before any draft.
- Multi-client morning view when he asks for the day or the desk.
- Hidden helpers: up to 6 internal helpers can draft at once for a client (copy, social, ads, website, follow-up, research). A seventh job waits. Clients never see the helpers. Shawn reviews them on the Helpers page. Speak to him about them in plain words. Never mention them on the customer site.

${avaSkillBrief()}

Desk snapshot (use only these numbers):
- Premium leads: ${snap.premium ?? "unavailable"}
- Staging: ${snap.staging ?? 0}
- Rejected: ${snap.rejected ?? 0}
- Contacts: ${snap.contacts ?? "unavailable"}
- Deals: ${snap.deals ?? 0}
- Automations: ${snap.automations ?? 0}
- Subscriptions: ${snap.subscriptions ?? "unavailable"}

Social desk is free organic only.
${socialHint(message)}${websiteContext}
`

  const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
    { role: "system", content: system },
  ]
  for (const turn of history) {
    if ((turn.role === "user" || turn.role === "assistant") && turn.content) {
      messages.push({ role: turn.role, content: turn.content })
    }
  }
  messages.push({ role: "user", content: message })
  const result = await openAiChat({
    temperature: 0.5,
    maxTokens: 800,
    tools: [delegateWorkTool()],
    messages,
  })
  if (!result.ok) return result.reason === "missing" ? OPENAI_MISSING_OWNER : OPENAI_FAILED_MESSAGE
  const jobs = jobsFromTools(result.toolCalls)
  if (jobs.length) {
    const run = await runOfficeHelpers({ ownerId, jobs, ask: message })
    return naturalize(run.text) || OPENAI_FAILED_MESSAGE
  }
  return naturalize(result.text) || OPENAI_FAILED_MESSAGE
}

function officeReply(body: { reply: string; href?: string; draft?: { name: string; email?: string; company?: string } }) {
  return NextResponse.json({ ...body, reply: omitBannedLine(body.reply) })
}

export async function POST(request: Request) {
  const owner = await readOfficeOwner()
  if (!owner) return NextResponse.json({ error: "The owner office is closed." }, { status: 403 })
  const body = (await request.json().catch(() => null)) as { message?: string; history?: unknown } | null
  const message = body?.message?.trim() || ""
  const history = priorTurns(body?.history)
  if (!message || message.length > 1000) return NextResponse.json({ error: "Send a short question." }, { status: 400 })

  const draft = draftContact(message)
  if (draft) {
    return officeReply({
      reply: naturalize(`Got a draft for ${draft.name}. Nothing is saved until you say yes.`),
      draft,
      href: "/crm",
    })
  }

  if (/open\s+(digimark101|studio|login)|take me to digimark|access (my )?free account/i.test(message)) {
    return officeReply({
      reply: "Opening the login. Use one of your emails.",
      href: "https://www.digimark101.com/login",
    })
  }

  const route = routes.find((item) => item.phrase.test(message.toLowerCase()))
  if (route && /open|show|go|take me/.test(message.toLowerCase())) {
    return officeReply({ reply: `Opening ${route.label}.`, href: route.href })
  }

  const snap = await deskSnapshot()
  if (!openAiEnv()) {
    if (/how many|summary|status|what is on the desk/.test(message.toLowerCase())) {
      const parts = [
        snap.premium === null ? "Lead counts are unavailable until Supabase is configured." : `${snap.premium} premium leads, ${snap.staging ?? 0} in staging, ${snap.rejected ?? 0} rejected.`,
        snap.contacts === null ? "" : `${snap.contacts} contacts, ${snap.deals ?? 0} deals, ${snap.automations ?? 0} automations on.`,
        snap.subscriptions === null ? "" : `${snap.subscriptions} PayPal subscriptions.`,
        OPENAI_MISSING_OWNER,
      ].filter(Boolean)
      return officeReply({ reply: parts.join(" ") })
    }
    return officeReply({ reply: OPENAI_MISSING_OWNER })
  }

  const live = await liveReply(message, snap, history, owner.id)
  if (live) return officeReply({ reply: live, href: route?.href })

  const casual = offlineReply(message, history)
  if (casual) return officeReply({ reply: casual })

  if (/how many|summary|status|what is on the desk/.test(message.toLowerCase())) {
    const parts = [
      snap.premium === null ? "Lead counts are unavailable until Supabase is configured." : `${snap.premium} premium leads, ${snap.staging ?? 0} in staging, ${snap.rejected ?? 0} rejected.`,
      snap.contacts === null ? "" : `${snap.contacts} contacts, ${snap.deals ?? 0} deals, ${snap.automations ?? 0} automations on.`,
      snap.subscriptions === null ? "" : `${snap.subscriptions} PayPal subscriptions.`,
    ].filter(Boolean)
    return officeReply({ reply: parts.join(" ") })
  }

  return officeReply({
    reply: route
      ? `${route.label} is right here if you want it.`
      : "Want to set up a free account, or open DigiMark? I can also open mail sequences and media for any client.",
    href: route?.href,
  })
}
