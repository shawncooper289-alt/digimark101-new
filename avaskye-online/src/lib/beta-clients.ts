/**
 * Shape beta seats, setup summaries, and owner-only notes for the office.
 * Phone, tax id, street address, and the onboarding email columns are never selected.
 * Authorization stays on the office session. This module does not read user_metadata.
 */

export type OfficeRow = Record<string, unknown>

export const ONBOARDING_SUMMARY_SELECT =
  "user_id,onboarding_complete,niche,business_name,client_name,offer,goals,main_roadblock,growth_plan,business_website"

export const ONBOARDING_SUMMARY_SELECT_BASIC =
  "user_id,onboarding_complete,niche,business_name,client_name,offer,goals,business_website"

/** Columns the office summary must not request. The signed-in client still owns the full row. */
export const HIDDEN_ONBOARDING_FIELDS = [
  "ein_tax_id",
  "personal_phone",
  "business_phone",
  "personal_email",
  "business_email",
  "business_address",
] as const

/** Latest rows kept for one beta account. The cap is per user, not across the whole desk. */
export const NOTES_PER_USER = 40
export const SESSIONS_PER_USER = 80

export function activityQuery(columns: string, userId: string, limit: number) {
  return `select=${columns}&user_id=eq.${encodeURIComponent(userId)}&order=created_at.desc&limit=${limit}`
}

export const COMPLETENESS_FIELDS = [
  "client_name",
  "business_name",
  "niche",
  "offer",
  "goals",
  "main_roadblock",
  "growth_plan",
  "business_website",
] as const

export type OnboardingSummary = {
  userId: string
  complete: boolean
  filled: number
  total: number
  niche: string
  businessName: string
  clientName: string
  offer: string
  goals: string
  roadblock: string
  plan: string
  website: string
}

export type BetaNote = {
  id: string
  userId: string
  body: string
  page: string
  createdAt: string
}

export type OutcomeTally = {
  completed: number
  skipped: number
  corrected: number
  niches: string[]
  shown: number
}

export type BetaClientCard = {
  id: string
  email: string
  status: string
  source: string
  isBeta: boolean
  plan: string
  userId: string
  inviteSentAt: string
  onboarding: OnboardingSummary | null
  outcomes: OutcomeTally
  notes: BetaNote[]
}

export function cell(row: OfficeRow, key: string) {
  const value = row[key]
  if (typeof value === "string") return value.trim()
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  return ""
}

export function isBetaSeat(row: OfficeRow) {
  const flag = row.is_beta
  if (flag === true || flag === "true" || flag === "t") return true
  return cell(row, "source") === "beta"
}

export function clip(value: string, max = 280) {
  const clean = value.replace(/\s+/g, " ").trim()
  if (clean.length <= max) return clean
  return `${clean.slice(0, max - 1)}…`
}

export function summarizeOnboarding(row: OfficeRow): OnboardingSummary {
  const filled = COMPLETENESS_FIELDS.filter((field) => cell(row, field).length > 0).length
  return {
    userId: cell(row, "user_id"),
    complete: row.onboarding_complete === true || cell(row, "onboarding_complete") === "true",
    filled,
    total: COMPLETENESS_FIELDS.length,
    niche: cell(row, "niche"),
    businessName: cell(row, "business_name"),
    clientName: cell(row, "client_name"),
    offer: clip(cell(row, "offer")),
    goals: clip(cell(row, "goals")),
    roadblock: clip(cell(row, "main_roadblock")),
    plan: clip(cell(row, "growth_plan"), 400),
    website: cell(row, "business_website"),
  }
}

export function tallyOutcomes(rows: OfficeRow[]): OutcomeTally {
  const niches = new Set<string>()
  let completed = 0
  let skipped = 0
  let corrected = 0
  for (const row of rows) {
    const outcome = cell(row, "outcome")
    if (outcome === "completed") completed += 1
    else if (outcome === "skipped") skipped += 1
    else if (outcome === "corrected") corrected += 1
    const niche = cell(row, "niche")
    if (niche) niches.add(niche)
  }
  return { completed, skipped, corrected, niches: [...niches], shown: rows.length }
}

function asNote(row: OfficeRow): BetaNote {
  return {
    id: cell(row, "id"),
    userId: cell(row, "user_id"),
    body: cell(row, "body"),
    page: cell(row, "page"),
    createdAt: cell(row, "created_at"),
  }
}

export function buildBetaClientView(input: {
  seats: OfficeRow[]
  onboarding: OfficeRow[]
  notes: OfficeRow[]
  sessions: OfficeRow[]
}) {
  const onboardingByUser = new Map<string, OnboardingSummary>()
  for (const row of input.onboarding) {
    const summary = summarizeOnboarding(row)
    if (summary.userId) onboardingByUser.set(summary.userId, summary)
  }
  const notesByUser = new Map<string, BetaNote[]>()
  for (const row of input.notes) {
    const note = asNote(row)
    const list = notesByUser.get(note.userId) ?? []
    list.push(note)
    notesByUser.set(note.userId, list)
  }
  const sessionsByUser = new Map<string, OfficeRow[]>()
  for (const row of input.sessions) {
    const userId = cell(row, "user_id")
    const list = sessionsByUser.get(userId) ?? []
    list.push(row)
    sessionsByUser.set(userId, list)
  }

  const seenUsers = new Set<string>()
  const clients: BetaClientCard[] = []
  for (const row of input.seats) {
    if (!isBetaSeat(row)) continue
    const userId = cell(row, "user_id")
    if (userId) seenUsers.add(userId)
    clients.push({
      id: cell(row, "id"),
      email: cell(row, "email") || "No email",
      status: cell(row, "status") || "unknown",
      source: cell(row, "source") || "unknown",
      isBeta: isBetaSeat(row),
      plan: cell(row, "plan_key"),
      userId,
      inviteSentAt: cell(row, "invite_sent_at"),
      onboarding: userId ? onboardingByUser.get(userId) ?? null : null,
      outcomes: tallyOutcomes(userId ? sessionsByUser.get(userId) ?? [] : []),
      notes: userId ? notesByUser.get(userId) ?? [] : [],
    })
  }

  const notesWithoutSeat = input.notes
    .map(asNote)
    .filter((note) => note.userId && !seenUsers.has(note.userId))

  return { clients, notesWithoutSeat }
}

export function summarySelectOmitsSecrets(select: string) {
  const columns = select.split(",").map((part) => part.trim())
  return HIDDEN_ONBOARDING_FIELDS.every((field) => !columns.includes(field))
}
