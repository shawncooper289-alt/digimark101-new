// Request handling for beta-onboarding. No Deno and no service role.
// index.ts opens a user-scoped Supabase client and passes it in.

import { ONBOARDING_TEXT_FIELDS } from "../../../lib/onboarding/fields.ts"
import { isNoRoadblock, NO_ROADBLOCK_NOTE, starterGrowthPlan } from "../../../lib/onboarding/growth-plan.ts"
import {
  CONTACT_QUESTIONS,
  LEGACY_QUESTIONS,
  PLAYBOOK_QUESTIONS,
  type InterviewQuestion,
  type LegacyQuestion,
  type NicheBranch,
  type QuestionKind,
} from "./questions.ts"

export const DONE_MESSAGE = "Onboarding complete. Welcome to Studio."
export const REQUIRED_MESSAGE = "This one is required. You can skip optional questions, but not this one."
export const EMAIL_MESSAGE = "That does not look like an email address. Type it like name@example.com."
export const SEAT_PENDING_MESSAGE = "Your beta seat is reserved and still pending. Open Studio so it can be claimed. This function does not activate a seat."
export const SEAT_NOT_BETA_MESSAGE = "This account does not have an active beta seat."

export const REQUIRED_FIELDS = ["client_name", "personal_email", "business_name", "business_website"] as const
const REQUIRED = new Set<string>(REQUIRED_FIELDS)
const SENSITIVE = new Set(["ein_tax_id", "business_license_number"])
const SKIP = /^\s*(skip|pass|next|skip (?:it|this|that|this one))\s*[.!]*\s*$/i
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const STATUSES = new Set(["pending", "accepted", "declined", "applied"])

export const MAX_ADJUSTMENT_FIELDS = 40
export const WRITABLE_FIELDS = ONBOARDING_TEXT_FIELDS.filter((field) => field !== "ein_tax_id")
export const SKIPPABLE_FIELDS = WRITABLE_FIELDS.filter((field) => !REQUIRED.has(field))
const WRITABLE = new Set<string>(WRITABLE_FIELDS)
const SKIPPABLE = new Set<string>(SKIPPABLE_FIELDS)

const SOCIAL_LINKS: readonly [RegExp, string][] = [
  [/instagram\.com/i, "instagram_url"],
  [/facebook\.com/i, "facebook_url"],
  [/google\./i, "google_business_url"],
  [/linkedin\.com/i, "linkedin_url"],
  [/tiktok\.com/i, "tiktok_url"],
  [/youtube\.com|youtu\.be/i, "youtube_url"],
  [/x\.com|twitter\.com/i, "x_url"],
]

export type SeatKind = "active" | "pending" | "not_beta"
export type SeatInfo = { kind: SeatKind; is_beta: boolean; source: string | null; status: string | null }

export function parseSeat(data: unknown): SeatInfo | null {
  if (!data || typeof data !== "object") return null
  const row = data as Record<string, unknown>
  if (row.kind !== "active" && row.kind !== "pending" && row.kind !== "not_beta") return null
  return {
    kind: row.kind,
    is_beta: row.is_beta === true,
    source: typeof row.source === "string" ? row.source : null,
    status: typeof row.status === "string" ? row.status : null,
  }
}
export type AdjustmentStatus = "pending" | "accepted" | "declined" | "applied"
export type SuggestedBy = "seat_holder" | "ava"

export type Profile = { values: Record<string, string>; skipped: string[]; complete: boolean }

export type ProfilePatch = { values?: Record<string, string>; skipped?: string[]; complete?: boolean }

export type NewAdjustment = {
  field_names: string[]
  current_value: Record<string, string>
  proposed_value: Record<string, string>
  note: string | null
  status: "pending" | "applied"
}

export type AdjustmentRow = {
  id: string
  user_id?: string
  suggested_by: string
  field_names: string[]
  current_value: Record<string, unknown>
  proposed_value: Record<string, unknown>
  note: string | null
  status: string
  created_at: string
  updated_at: string
  resolved_at: string | null
}

export type DbError = { message: string } | null

export interface BetaDb {
  seat(): Promise<{ data: SeatInfo | null; error: DbError }>
  profile(): Promise<{ data: Record<string, unknown> | null; error: DbError }>
  saveProfile(patch: ProfilePatch): Promise<{ error: DbError }>
  addAdjustment(input: NewAdjustment): Promise<{ data: { id: string } | null; error: DbError }>
  listAdjustments(status?: AdjustmentStatus): Promise<{ data: AdjustmentRow[]; error: DbError }>
  getAdjustment(id: string): Promise<{ data: AdjustmentRow | null; error: DbError }>
  setAdjustmentStatus(id: string, status: AdjustmentStatus): Promise<{ data: AdjustmentRow | null; error: DbError }>
  applyAdjustment(id: string): Promise<{ data: { unchanged: boolean } | null; error: DbError }>
}

export type HandlerResult = { status: number; body: Record<string, unknown> }

type Mode = "legacy" | "playbook"

export function clip(value: string) {
  return value.trim().slice(0, 2000)
}

export function emailAddress(value: string) {
  const match = value.match(EMAIL)
  return match ? match[0].slice(0, 2000) : null
}

export function emailOk(value: string | undefined) {
  if (!value?.trim()) return false
  return emailAddress(value) === value.trim()
}

export function nicheBranch(text: string | undefined): NicheBranch | null {
  if (!text) return null
  const q = text.toLowerCase()
  if (/bakery|baker|cafe|coffee|restaurant|salon|plumb|hvac|dentist|clinic|real estate|realtor|local|home service|gym|contractor|landscap|cleaning|roof/.test(q)) return "local_service"
  if (/store|ecommerce|e-commerce|shopify|retail|sku|ship/.test(q)) return "ecommerce"
  if (/coach|course|creator|youtube|influencer|podcast|community/.test(q)) return "creator"
  if (/consult|agency|lawyer|account|professional|saas|software|b2b|freelance/.test(q)) return "professional"
  return "other"
}

export function socialFields(answer: string, existingWebsite?: string) {
  const fields: Record<string, string> = { social_profiles: clip(answer) }
  const links = answer.match(/https?:\/\/\S+/gi) ?? []
  for (const link of links) {
    const clean = link.replace(/[),.;]+$/, "").slice(0, 2000)
    const known = SOCIAL_LINKS.find(([pattern]) => pattern.test(clean))
    if (known) fields[known[1]] = clean
    else if (!fields.business_website && !existingWebsite?.trim()) fields.business_website = clean
  }
  return fields
}

function priceSnippet(answer: string) {
  const found = answer.match(/\$\s?\d[\d,]*(?:\.\d{2})?|\b\d[\d,]*(?:\.\d{2})?\s?(?:dollars|usd|a month|\/mo)\b/i)
  return clip(found?.[0] ?? answer)
}

export function profileFromRow(row: Record<string, unknown> | null): Profile {
  const values: Record<string, string> = {}
  const rawSkipped = Array.isArray(row?.skipped_fields) ? row.skipped_fields : []
  const skipped = SKIPPABLE_FIELDS.filter((field) => rawSkipped.includes(field))
  if (row) {
    for (const field of WRITABLE_FIELDS) {
      const value = row[field]
      if (typeof value === "string" && value.trim()) values[field] = clip(value)
    }
  }
  return { values, skipped, complete: row?.onboarding_complete === true }
}

export function missingRequired(profile: Profile) {
  return REQUIRED_FIELDS.filter((field) => !profile.values[field]?.trim())
}

export function interviewList(profile: Profile) {
  const branch = nicheBranch(profile.values.niche)
  const playbook = PLAYBOOK_QUESTIONS.filter((item) => !item.when || (branch !== null && item.when.includes(branch)))
  return [...playbook, ...CONTACT_QUESTIONS]
}

export function interviewIds(niche: string | undefined) {
  return interviewList({ values: niche ? { niche } : {}, skipped: [], complete: false }).map((item) => item.id)
}

export function questionCovered(profile: Profile, fields: readonly string[]) {
  return fields.some((field) => Boolean(profile.values[field]?.trim()) || profile.skipped.includes(field))
}

export function nextInterview(profile: Profile) {
  return interviewList(profile).find((item) => !questionCovered(profile, item.fields)) ?? null
}

type Parsed =
  | { ok: false; code: "required" | "invalid_email"; message: string }
  | { ok: true; skipped: true }
  | { ok: true; skipped: false; fields: Record<string, string> }

export function parseAnswer(question: { required: boolean; kind: QuestionKind; fields: readonly string[] }, raw: string, existingWebsite?: string): Parsed {
  const trimmed = typeof raw === "string" ? raw.trim() : ""
  if (!trimmed || SKIP.test(trimmed)) {
    if (question.required) return { ok: false, code: "required", message: REQUIRED_MESSAGE }
    return { ok: true, skipped: true }
  }
  if (question.kind === "email") {
    const address = emailAddress(trimmed)
    if (!address) return { ok: false, code: "invalid_email", message: EMAIL_MESSAGE }
    const fields: Record<string, string> = {}
    for (const field of question.fields) fields[field] = address
    return { ok: true, skipped: false, fields }
  }
  if (question.kind === "roadblock") {
    return { ok: true, skipped: false, fields: { main_roadblock: isNoRoadblock(trimmed) ? NO_ROADBLOCK_NOTE : clip(trimmed) } }
  }
  if (question.kind === "socials") return { ok: true, skipped: false, fields: socialFields(trimmed, existingWebsite) }
  if (question.kind === "offer") return { ok: true, skipped: false, fields: { offer: clip(trimmed), pricing: priceSnippet(trimmed) } }
  const value = clip(trimmed)
  const fields: Record<string, string> = {}
  for (const field of question.fields) fields[field] = value
  return { ok: true, skipped: false, fields }
}

export function firstAction(profile: Profile, playbookOpen: boolean) {
  if (playbookOpen) {
    return { id: "continue_setup", title: "A few more setup questions are still open.", href: "/studio/setup" }
  }
  const website = profile.values.business_website ?? ""
  const noSite = !website || /don'?t have|do not have|no site|not ready/i.test(website)
  if (noSite) {
    return { id: "draft_page", title: "Ask Ava to draft a simple page. Nothing is published until you say yes.", href: "/studio/setup" }
  }
  return { id: "review_growth_plan", title: "Review your first growth plan in Account setup.", href: "/studio/setup" }
}

function ordered(fields: Record<string, string>) {
  const names = WRITABLE_FIELDS.filter((field) => Object.prototype.hasOwnProperty.call(fields, field))
  const proposed: Record<string, string> = {}
  for (const name of names) proposed[name] = fields[name]
  return { names, proposed }
}

function publicAdjustment(row: AdjustmentRow) {
  const proposed: Record<string, string> = {}
  const current: Record<string, string> = {}
  for (const field of WRITABLE_FIELDS) {
    const next = row.proposed_value?.[field]
    const prev = row.current_value?.[field]
    if (typeof next === "string" && next.trim()) proposed[field] = clip(next)
    if (typeof prev === "string" && prev.trim()) current[field] = clip(prev)
  }
  const suggested: SuggestedBy = row.suggested_by === "ava" ? "ava" : "seat_holder"
  const status: AdjustmentStatus = STATUSES.has(row.status) ? row.status as AdjustmentStatus : "pending"
  return {
    id: row.id,
    suggested_by: suggested,
    field_names: WRITABLE_FIELDS.filter((field) => asList(row.field_names).includes(field) && proposed[field]),
    current_value: current,
    proposed_value: proposed,
    note: typeof row.note === "string" && row.note.trim() ? clip(row.note) : null,
    status,
    created_at: row.created_at,
    updated_at: row.updated_at,
    resolved_at: row.resolved_at,
  }
}

function asList(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []
}

function seatMessage(seat: SeatInfo) {
  if (seat.kind === "pending") return SEAT_PENDING_MESSAGE
  if (seat.kind === "not_beta") return SEAT_NOT_BETA_MESSAGE
  return null
}

function interviewStep(profile: Profile, id: string) {
  const index = interviewList(profile).findIndex((item) => item.id === id)
  return index >= 0 ? index + 1 : null
}

function playbookPointer(profile: Profile) {
  const next = nextInterview(profile)
  if (!next) return null
  const step = interviewStep(profile, next.id)
  return {
    question_id: next.id,
    step,
    question: next.ask,
    field: next.fields[0],
    fields: [...next.fields],
    required: next.required,
    suggestions: [...next.suggestions],
  }
}

function questionBody(profile: Profile, seat: SeatInfo, mode: Mode, question: { step: number; question: string; field: string; fields: readonly string[]; required: boolean; questionId: string; suggestions?: readonly string[] }, extra: Record<string, unknown> = {}) {
  const body: Record<string, unknown> = {
    done: false,
    step: question.step,
    question: question.question,
    field: question.field,
    fields: [...question.fields],
    question_id: question.questionId,
    required: question.required,
    mode,
    seat,
    onboarding_complete: profile.complete,
    missing_required: [...missingRequired(profile)],
    filled: Object.keys(profile.values),
    saved: false,
    ...extra,
  }
  if (question.suggestions) body.suggestions = [...question.suggestions]
  return body
}

function legacyBody(profile: Profile, seat: SeatInfo, question: LegacyQuestion, extra: Record<string, unknown> = {}) {
  return questionBody(profile, seat, "legacy", {
    step: question.step,
    question: question.question,
    field: question.field,
    fields: [question.field],
    required: question.required,
    questionId: question.field,
  }, extra)
}

function playbookBody(profile: Profile, seat: SeatInfo, question: InterviewQuestion, extra: Record<string, unknown> = {}) {
  return questionBody(profile, seat, "playbook", {
    step: interviewStep(profile, question.id) ?? 1,
    question: question.ask,
    field: question.fields[0],
    fields: question.fields,
    required: question.required,
    questionId: question.id,
    suggestions: question.suggestions,
  }, extra)
}

function doneBody(profile: Profile, seat: SeatInfo, mode: Mode, extra: Record<string, unknown> = {}) {
  const open = nextInterview(profile)
  const playbookOpen = Boolean(open)
  const body: Record<string, unknown> = {
    done: true,
    message: DONE_MESSAGE,
    mode,
    seat,
    onboarding_complete: true,
    playbook_open: playbookOpen,
    missing_required: [...missingRequired(profile)],
    filled: Object.keys(profile.values),
    growth_plan: profile.values.growth_plan ?? null,
    next_action: firstAction(profile, playbookOpen),
    saved: false,
    ...extra,
  }
  if (open) body.playbook_next = playbookPointer(profile)
  return body
}

function blocked(profile: Profile, seat: SeatInfo, mode: Mode, question: InterviewQuestion | LegacyQuestion | null) {
  const message = seatMessage(seat) ?? SEAT_NOT_BETA_MESSAGE
  const code = seat.kind === "pending" ? "seat_pending" : "seat_not_beta"
  if (question && "ask" in question) return { status: 200, body: playbookBody(profile, seat, question, { saved: false, code, message }) }
  if (question && "step" in question) return { status: 200, body: legacyBody(profile, seat, question, { saved: false, code, message }) }
  return { status: 200, body: { done: false, code, message, seat, mode, saved: false, onboarding_complete: profile.complete, missing_required: [...missingRequired(profile)] } }
}

function failSave(seat: SeatInfo, error: { message: string }): HandlerResult {
  if (error.message === "migration_required") {
    return { status: 503, body: { error: "Apply the latest migration before saving skips or adjustments.", code: "migration_required", seat } }
  }
  if (error.message === "conflict") {
    return { status: 409, body: { error: "That suggestion can no longer change.", code: "conflict", seat } }
  }
  return { status: 500, body: { error: "Could not save your account setup.", code: "save_failed", seat } }
}

function starterPlan(profile: Profile) {
  return starterGrowthPlan({
    business: profile.values.business_name,
    customer: profile.values.target_customer,
    sources: profile.values.lead_sources,
    goal: profile.values.goals,
    offer: profile.values.offer,
    website: profile.values.business_website,
    roadblock: profile.values.main_roadblock,
  }).slice(0, 2000)
}

async function writeFields(db: BetaDb, profile: Profile, fields: Record<string, string>, note: string | null, options?: { complete?: boolean; record?: boolean }) {
  const changed: Record<string, string> = {}
  for (const [key, value] of Object.entries(fields)) {
    if (!WRITABLE.has(key) || SENSITIVE.has(key)) continue
    if (profile.values[key] !== value) changed[key] = value
  }
  const skipped = profile.skipped.filter((field) => !Object.prototype.hasOwnProperty.call(fields, field))
  const skipChanged = skipped.join("\0") !== profile.skipped.join("\0")
  const markComplete = options?.complete === true && !profile.complete
  if (!Object.keys(changed).length && !skipChanged && !markComplete) {
    return { ok: true as const, profile, unchanged: true, history: true }
  }
  const saved = await db.saveProfile({
    values: Object.keys(changed).length ? changed : undefined,
    skipped: skipChanged ? skipped : undefined,
    complete: markComplete ? true : undefined,
  })
  if (saved.error) return { ok: false as const, error: saved.error }
  const next: Profile = {
    values: { ...profile.values, ...changed },
    skipped,
    complete: profile.complete || markComplete,
  }
  if (!Object.keys(changed).length || options?.record === false) return { ok: true as const, profile: next, unchanged: false, history: true }
  const { names, proposed } = ordered(changed)
  const current: Record<string, string> = {}
  for (const name of names) {
    if (profile.values[name]) current[name] = profile.values[name]
  }
  const history = await db.addAdjustment({ field_names: names, current_value: current, proposed_value: proposed, note, status: "applied" })
  return { ok: true as const, profile: next, unchanged: false, history: !history.error }
}

async function rememberSkip(db: BetaDb, profile: Profile, fields: readonly string[]) {
  const next = SKIPPABLE_FIELDS.filter((field) => profile.skipped.includes(field) || fields.includes(field))
  if (next.join("\0") === profile.skipped.join("\0")) return { ok: true as const, profile }
  const saved = await db.saveProfile({ skipped: next })
  if (saved.error) return { ok: false as const, error: saved.error }
  return { ok: true as const, profile: { ...profile, skipped: next } }
}

function legacyQuestion(step: number) {
  return LEGACY_QUESTIONS.find((item) => item.step === step) ?? null
}

function nextOpenLegacy(profile: Profile, start: number) {
  for (let step = Math.max(1, start); step <= LEGACY_QUESTIONS.length; step += 1) {
    const question = legacyQuestion(step)
    if (question && !questionCovered(profile, [question.field])) return question
  }
  return null
}

function fieldQuestion(profile: Profile, field: string, mode: Mode): InterviewQuestion | LegacyQuestion | null {
  if (mode === "legacy") return legacyQuestion(LEGACY_QUESTIONS.find((item) => item.field === field)?.step ?? 0)
  return [...PLAYBOOK_QUESTIONS, ...CONTACT_QUESTIONS].find((item) => item.fields.includes(field)) ?? null
}

function validationBody(profile: Profile, seat: SeatInfo, mode: Mode, question: InterviewQuestion | LegacyQuestion, parsed: { code: string; message: string }) {
  if ("ask" in question) return { status: 200, body: playbookBody(profile, seat, question, { code: parsed.code, message: parsed.message, saved: false }) }
  return { status: 200, body: legacyBody(profile, seat, question, { code: parsed.code, message: parsed.message, saved: false }) }
}

async function finish(db: BetaDb, profile: Profile, seat: SeatInfo, mode: Mode, allowOpenPlaybook: boolean): Promise<HandlerResult> {
  const missing = missingRequired(profile)
  if (missing.length) {
    const question = fieldQuestion(profile, missing[0], mode)
    if (!question) return { status: 200, body: { done: false, code: "required", message: REQUIRED_MESSAGE, field: missing[0], seat, mode, saved: false } }
    return validationBody(profile, seat, mode, question, { code: "required", message: REQUIRED_MESSAGE })
  }
  if (!emailOk(profile.values.personal_email)) {
    const question = fieldQuestion(profile, "personal_email", mode)
    if (question) return validationBody(profile, seat, mode, question, { code: "invalid_email", message: EMAIL_MESSAGE })
  }
  const playbookOpen = Boolean(nextInterview(profile))
  if (playbookOpen && !allowOpenPlaybook) {
    const next = nextInterview(profile)
    return { status: 200, body: next ? playbookBody(profile, seat, next, { code: "incomplete", saved: false }) : { done: false, code: "incomplete", seat, mode, saved: false } }
  }
  if (seat.kind !== "active") return blocked(profile, seat, mode, allowOpenPlaybook ? nextOpenLegacy(profile, 1) : nextInterview(profile))
  const already = profile.complete && (playbookOpen || Boolean(profile.values.growth_plan))
  if (already && (playbookOpen || profile.values.growth_plan)) {
    return { status: 200, body: doneBody(profile, seat, mode, { saved: false }) }
  }
  const fields: Record<string, string> = {}
  let note: string | null = null
  if (!playbookOpen && !profile.values.growth_plan) {
    fields.growth_plan = starterPlan(profile)
    note = "starter_growth_plan"
  }
  const wrote = await writeFields(db, profile, fields, note, { complete: true })
  if (!wrote.ok) return failSave(seat, wrote.error)
  return { status: 200, body: doneBody(wrote.profile, seat, mode, { saved: !wrote.unchanged || !profile.complete, ...(wrote.history ? {} : { history: false }) }) }
}

function readNote(value: unknown) {
  if (value == null) return null
  if (typeof value !== "string") return "invalid" as const
  const trimmed = clip(value)
  return trimmed || null
}

function readChanges(record: Record<string, unknown>) {
  const source = record.fields && typeof record.fields === "object" && !Array.isArray(record.fields)
    ? record.fields as Record<string, unknown>
    : typeof record.field === "string" && typeof (record.answer ?? record.value) === "string"
      ? { [record.field]: (record.answer ?? record.value) as string }
      : null
  if (!source) return { ok: false as const, code: "invalid_shape", error: "Send fields as an object of text values." }
  if (Object.keys(source).some((key) => SENSITIVE.has(key))) {
    return { ok: false as const, code: "sensitive_field", error: "Tax ids and license numbers are not saved from this function." }
  }
  const values: Record<string, string> = {}
  for (const [key, value] of Object.entries(source)) {
    if (!WRITABLE.has(key)) return { ok: false as const, code: "unknown_field", error: "That field is not on the account setup form." }
    if (typeof value !== "string") return { ok: false as const, code: "invalid_shape", error: "Send each answer as text." }
    const trimmed = clip(value)
    if (!trimmed) return { ok: false as const, code: "empty_value", error: "A blank answer does not erase a saved field." }
    values[key] = trimmed
  }
  if (!Object.keys(values).length) return { ok: false as const, code: "invalid_shape", error: "Send at least one field." }
  return { ok: true as const, values }
}

function badRequest(code: string, error: string): HandlerResult {
  return { status: 400, body: { error, code } }
}

async function loadContext(db: BetaDb) {
  const seatResult = await db.seat()
  if (seatResult.error?.message === "seat_unavailable" || !seatResult.data) {
    return { error: { status: 503, body: { error: "Seat check is unavailable. Apply the latest migration on staging, then try again.", code: "seat_unavailable" } } }
  }
  const profileResult = await db.profile()
  if (profileResult.error) {
    if (profileResult.error.message === "migration_required") return { error: failSave(seatResult.data, profileResult.error) }
    return { error: { status: 500, body: { error: "Could not read your account setup.", code: "read_failed", seat: seatResult.data } } }
  }
  return { seat: seatResult.data, profile: profileFromRow(profileResult.data) }
}

async function statusResponse(db: BetaDb, profile: Profile, seat: SeatInfo): Promise<HandlerResult> {
  const listed = await db.listAdjustments("pending")
  const pending = listed.error ? null : listed.data.length
  const next = nextInterview(profile)
  const missing = missingRequired(profile)
  const message = seatMessage(seat)
  const shared: Record<string, unknown> = {
    seat,
    mode: "playbook",
    onboarding_complete: profile.complete,
    missing_required: [...missing],
    filled: Object.keys(profile.values),
    skipped: profile.skipped,
    profile: profile.values,
    pending_suggestions: pending,
    saved: false,
    ...(message ? { message } : {}),
    ...(listed.error ? { history: false } : {}),
  }
  if (next) return { status: 200, body: { ...playbookBody(profile, seat, next), ...shared, done: false } }
  if (missing.length) {
    const question = fieldQuestion(profile, missing[0], "playbook")
    const body = question && "ask" in question
      ? { ...playbookBody(profile, seat, question, { code: "required", message: REQUIRED_MESSAGE }), ...shared }
      : { ...shared, done: false, code: "required", message: REQUIRED_MESSAGE, field: missing[0] }
    return { status: 200, body }
  }
  if (!emailOk(profile.values.personal_email)) {
    const question = fieldQuestion(profile, "personal_email", "playbook")
    if (question && "ask" in question) {
      return { status: 200, body: { ...playbookBody(profile, seat, question, { code: "invalid_email", message: EMAIL_MESSAGE }), ...shared } }
    }
  }
  if (!profile.complete) {
    return { status: 200, body: { ...shared, done: false, code: "ready_to_finish" } }
  }
  return { status: 200, body: { ...doneBody(profile, seat, "playbook"), ...shared, done: true } }
}

export async function handleBetaOnboarding(db: BetaDb, body: unknown, userId: string): Promise<HandlerResult> {
  if (!userId) return { status: 401, body: { error: "Invalid user" } }
  if (!body || typeof body !== "object" || Array.isArray(body)) return badRequest("invalid_shape", "Send a JSON object.")
  const record = body as Record<string, unknown>
  if ("user_id" in record && record.user_id != null && String(record.user_id) !== userId) {
    return { status: 403, body: { error: "You can only change your own account setup.", code: "forbidden" } }
  }
  const loaded = await loadContext(db)
  if ("error" in loaded && loaded.error) return loaded.error
  const { seat, profile } = loaded as { seat: SeatInfo; profile: Profile }
  const action = typeof record.action === "string" ? record.action : ""

  if (action === "list") {
    if (record.status != null && (typeof record.status !== "string" || !STATUSES.has(record.status))) {
      return badRequest("invalid_shape", "Status must be pending, accepted, declined, or applied.")
    }
    const status = typeof record.status === "string" ? record.status as AdjustmentStatus : undefined
    const listed = await db.listAdjustments(status)
    if (listed.error) return failSave(seat, listed.error)
    const next = nextInterview(profile)
    return {
      status: 200,
      body: {
        done: !next && profile.complete && missingRequired(profile).length === 0,
        adjustments: listed.data.map(publicAdjustment),
        seat,
        mode: "playbook",
        ...(next ? playbookPointer(profile) : {}),
        saved: false,
      },
    }
  }

  if (action === "accept" || action === "decline" || action === "apply") {
    if (typeof record.suggestion_id !== "string" || !UUID.test(record.suggestion_id)) {
      return badRequest("invalid_shape", "Send the suggestion id.")
    }
    const found = await db.getAdjustment(record.suggestion_id)
    if (found.error) return failSave(seat, found.error)
    if (!found.data) return { status: 404, body: { error: "That suggestion was not found.", code: "not_found", seat } }
    const row = found.data
    if (action === "apply") {
      if (row.status === "applied") {
        return { status: 200, body: { ...await peek(profile, seat), saved: false, unchanged: true, suggestion: publicAdjustment(row) } }
      }
      if (row.status === "declined" || (row.status !== "pending" && row.status !== "accepted")) {
        return { status: 409, body: { error: "That suggestion can no longer be applied.", code: "conflict", seat, suggestion: publicAdjustment(row) } }
      }
      if (seat.kind !== "active") return blocked(profile, seat, "playbook", nextInterview(profile))
      const applied = await db.applyAdjustment(row.id)
      if (applied.error?.message === "not_found") {
        return { status: 404, body: { error: "That suggestion was not found.", code: "not_found", seat } }
      }
      if (applied.error || !applied.data) {
        return { status: 409, body: { error: "That suggestion can no longer be applied.", code: "conflict", seat, suggestion: publicAdjustment(row) } }
      }
      const fresh = await db.profile()
      const nextProfile = fresh.error ? profile : profileFromRow(fresh.data)
      const suggestion = publicAdjustment({ ...row, status: "applied" })
      if (applied.data.unchanged) {
        return { status: 200, body: { ...await peek(nextProfile, seat), saved: false, unchanged: true, suggestion } }
      }
      const view = await statusResponse(db, nextProfile, seat)
      return { status: 200, body: { ...view.body, saved: true, suggestion } }
    }
    const target = action === "accept" ? "accepted" : "declined"
    if (row.status === target) {
      return { status: 200, body: { saved: false, unchanged: true, suggestion: publicAdjustment(row), seat, done: false } }
    }
    if (row.status === "applied" || row.status === "declined" || (action === "accept" && row.status !== "pending")) {
      return { status: 409, body: { error: "That suggestion can no longer change.", code: "conflict", seat, suggestion: publicAdjustment(row) } }
    }
    const updated = await db.setAdjustmentStatus(row.id, target)
    if (updated.error) return failSave(seat, updated.error)
    return { status: 200, body: { saved: false, suggestion: publicAdjustment(updated.data ?? { ...row, status: target }), seat, done: false, onboarding_complete: profile.complete } }
  }

  if (action === "suggest" || action === "save") {
    const note = readNote(record.note)
    if (note === "invalid") return badRequest("invalid_shape", "Send the note as text.")
    const changes = readChanges(record)
    if (!changes.ok) return badRequest(changes.code, changes.error)
    if (Object.keys(changes.values).length > MAX_ADJUSTMENT_FIELDS) {
      return badRequest("too_many_fields", "Send 40 fields or fewer in one change.")
    }
    if (seat.kind !== "active") return blocked(profile, seat, "playbook", nextInterview(profile))
    if (action === "suggest") {
      const { names, proposed } = ordered(changes.values)
      const current: Record<string, string> = {}
      for (const name of names) if (profile.values[name]) current[name] = profile.values[name]
      const inserted = await db.addAdjustment({ field_names: names, current_value: current, proposed_value: proposed, note, status: "pending" })
      if (inserted.error || !inserted.data) return failSave(seat, inserted.error ?? { message: "save_failed" })
      const row: AdjustmentRow = {
        id: inserted.data.id,
        suggested_by: "seat_holder",
        field_names: names,
        current_value: current,
        proposed_value: proposed,
        note,
        status: "pending",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        resolved_at: null,
      }
      const next = nextInterview(profile)
      return { status: 200, body: { ...(next ? playbookBody(profile, seat, next) : { done: false, seat, mode: "playbook" }), saved: false, suggestion: publicAdjustment(row) } }
    }
    const wrote = await writeFields(db, profile, changes.values, note)
    if (!wrote.ok) return failSave(seat, wrote.error)
    const view = await statusResponse(db, wrote.profile, seat)
    return { status: 200, body: { ...view.body, saved: !wrote.unchanged, unchanged: wrote.unchanged, ...(wrote.history ? {} : { history: false }), wrote: changes.values } }
  }

  if (action === "status" || (action === "" && !("step" in record) && !("answer" in record))) {
    return statusResponse(db, profile, seat)
  }

  if (action === "next" || action === "finish") {
    const next = nextInterview(profile)
    if (next && action === "next") return { status: 200, body: playbookBody(profile, seat, next) }
    return finish(db, profile, seat, "playbook", false)
  }

  if (action === "answer") {
    const list = interviewList(profile)
    const byId = typeof record.question_id === "string"
      ? [...PLAYBOOK_QUESTIONS, ...CONTACT_QUESTIONS].find((item) => item.id === record.question_id) ?? null
      : null
    const byStep = !byId && Number.isFinite(Number(record.step))
      ? list[Math.floor(Number(record.step)) - 1] ?? null
      : null
    const question = byId ?? byStep ?? nextInterview(profile)
    if (!question) return finish(db, profile, seat, "playbook", false)
    if (typeof record.question_id === "string" && !byId) return badRequest("unknown_field", "That question is not part of this interview.")
    if (question.when) {
      const branch = nicheBranch(profile.values.niche)
      if (!branch || !question.when.includes(branch)) {
        const pointer = playbookPointer(profile)
        return { status: 200, body: { done: false, ...(pointer ?? {}), code: "not_applicable", message: "That question does not fit this business, so it was not saved.", seat, mode: "playbook", saved: false } }
      }
    }
    if (typeof record.answer !== "string") return badRequest("invalid_shape", "Send the answer as text.")
    const parsed = parseAnswer(question, record.answer, profile.values.business_website)
    if (!parsed.ok) return validationBody(profile, seat, "playbook", question, parsed)
    if (seat.kind !== "active") return blocked(profile, seat, "playbook", question)
    let current = profile
    if (parsed.skipped) {
      const skipped = await rememberSkip(db, current, question.fields)
      if (!skipped.ok) return failSave(seat, skipped.error)
      current = skipped.profile
    } else {
      const wrote = await writeFields(db, current, parsed.fields, null)
      if (!wrote.ok) return failSave(seat, wrote.error)
      current = wrote.profile
      const next = nextInterview(current)
      if (next) {
        return { status: 200, body: playbookBody(current, seat, next, { saved: !wrote.unchanged, outcome: "completed", wrote: parsed.fields, ...(wrote.history ? {} : { history: false }) }) }
      }
      const completed = await finish(db, current, seat, "playbook", false)
      return { status: completed.status, body: { ...completed.body, saved: completed.body.saved === true || !wrote.unchanged, outcome: "completed", wrote: parsed.fields, ...(wrote.history ? {} : { history: false }) } }
    }
    const next = nextInterview(current)
    if (!next) {
      const completed = await finish(db, current, seat, "playbook", false)
      return { status: completed.status, body: { ...completed.body, outcome: "skipped" } }
    }
    return { status: 200, body: playbookBody(current, seat, next, { saved: false, outcome: "skipped" }) }
  }

  if (action && action !== "legacy") return badRequest("unknown_action", "Unknown action.")

  const step = Math.floor(Number(record.step))
  const safeStep = Number.isFinite(step) ? step : 0
  if (safeStep > LEGACY_QUESTIONS.length) return finish(db, profile, seat, "legacy", true)
  const current = safeStep >= 1 && safeStep <= LEGACY_QUESTIONS.length ? legacyQuestion(safeStep) : null
  let working = profile
  if (current && typeof record.answer === "string") {
    const parsed = parseAnswer({ required: current.required, kind: current.kind, fields: [current.field] }, record.answer, profile.values.business_website)
    if (!parsed.ok) return validationBody(profile, seat, "legacy", current, parsed)
    if (seat.kind !== "active") return blocked(profile, seat, "legacy", current)
    if (parsed.skipped) {
      const skipped = await rememberSkip(db, working, [current.field])
      if (!skipped.ok) return failSave(seat, skipped.error)
      working = skipped.profile
    } else {
      const wrote = await writeFields(db, working, parsed.fields, null)
      if (!wrote.ok) return failSave(seat, wrote.error)
      working = wrote.profile
      const next = nextOpenLegacy(working, current.step + 1)
      if (!next) {
        const completed = await finish(db, working, seat, "legacy", true)
        return { status: completed.status, body: { ...completed.body, saved: completed.body.saved === true || !wrote.unchanged, ...(wrote.history ? {} : { history: false }) } }
      }
      return { status: 200, body: legacyBody(working, seat, next, { saved: !wrote.unchanged, ...(wrote.history ? {} : { history: false }) }) }
    }
  }
  const start = current ? current.step + (typeof record.answer === "string" ? 1 : 0) : 1
  const next = nextOpenLegacy(working, current && typeof record.answer !== "string" ? current.step : start)
  if (!next) return finish(db, working, seat, "legacy", true)
  const extra: Record<string, unknown> = { saved: false }
  if (typeof record.answer === "string") extra.outcome = "skipped"
  return { status: 200, body: legacyBody(working, seat, next, extra) }
}

async function peek(profile: Profile, seat: SeatInfo) {
  const next = nextInterview(profile)
  if (!next && profile.complete) return doneBody(profile, seat, "playbook")
  if (next) return playbookBody(profile, seat, next)
  return { done: false, seat, mode: "playbook", onboarding_complete: profile.complete }
}
