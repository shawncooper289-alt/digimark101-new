import { deskKeyRejected, deskRowsMaybe } from "@/lib/desk"
import { readOfficeOwner } from "@/lib/office-store"
import {
  ONBOARDING_SUMMARY_SELECT,
  ONBOARDING_SUMMARY_SELECT_BASIC,
  buildBetaClientView,
  cell,
  summarySelectOmitsSecrets,
  type OfficeRow,
} from "@/lib/beta-clients"

/**
 * Names of owner-readable adjustment tables, once that migration is in this repo.
 * Left empty on purpose: the in-flight beta adjustment work was not in the tree.
 * Add the table here and the office will list its rows for the signed-in owner.
 */
export const OPTIONAL_OWNER_TABLES: readonly string[] = []

const SEAT_COLUMNS = "id,email,plan_key,status,source,is_beta,user_id,invite_sent_at,paypal_subscription_id,updated_at"
const SEAT_COLUMNS_LEGACY = "id,email,plan_key,status,source,user_id,invite_sent_at,paypal_subscription_id,updated_at"

function userFilter(userIds: string[]) {
  const ids = [...new Set(userIds.filter(Boolean))]
  if (!ids.length) return ""
  return `user_id=in.(${ids.join(",")})`
}

async function ownerOpen() {
  return Boolean(await readOfficeOwner())
}

export async function loadOfficeSeats(limit = 100) {
  if (!(await ownerOpen())) return []
  const withBeta = await deskRowsMaybe("seats", `select=${SEAT_COLUMNS}&order=updated_at.desc&limit=${limit}`)
  if (withBeta) return withBeta
  return (await deskRowsMaybe("seats", `select=${SEAT_COLUMNS_LEGACY}&order=updated_at.desc&limit=${limit}`)) ?? []
}

async function loadBetaSeats() {
  const filtered = await deskRowsMaybe(
    "seats",
    `select=${SEAT_COLUMNS}&or=(is_beta.eq.true,source.eq.beta)&order=updated_at.desc&limit=200`,
  )
  if (filtered) return { rows: filtered, unavailable: false }
  const bySource = await deskRowsMaybe(
    "seats",
    `select=${SEAT_COLUMNS_LEGACY}&source=eq.beta&order=updated_at.desc&limit=200`,
  )
  if (bySource) return { rows: bySource, unavailable: false }
  return { rows: [] as OfficeRow[], unavailable: true }
}

async function loadOnboarding(userIds: string[]) {
  const filter = userFilter(userIds)
  if (!filter) return { rows: [] as OfficeRow[], unavailable: false }
  if (!summarySelectOmitsSecrets(ONBOARDING_SUMMARY_SELECT) || !summarySelectOmitsSecrets(ONBOARDING_SUMMARY_SELECT_BASIC)) {
    return { rows: [] as OfficeRow[], unavailable: true }
  }
  const full = await deskRowsMaybe("client_onboarding", `select=${ONBOARDING_SUMMARY_SELECT}&${filter}&limit=200`)
  const rows = full ?? (await deskRowsMaybe("client_onboarding", `select=${ONBOARDING_SUMMARY_SELECT_BASIC}&${filter}&limit=200`))
  if (!rows) return { rows: [] as OfficeRow[], unavailable: true }
  if (deskKeyRejected() && rows.length === 0) return { rows, unavailable: true }
  return { rows, unavailable: false }
}

export async function loadBetaDesk() {
  if (!(await ownerOpen())) {
    return {
      clients: [],
      notesWithoutSeat: [],
      seatsUnavailable: true,
      notesUnavailable: true,
      sessionsUnavailable: true,
      onboardingUnavailable: true,
      adjustments: [],
    }
  }
  const [seats, notes, sessions] = await Promise.all([
    loadBetaSeats(),
    deskRowsMaybe("beta_feedback", "select=id,user_id,body,page,created_at&order=created_at.desc&limit=200"),
    deskRowsMaybe("onboarding_sessions", "select=id,user_id,question_id,outcome,niche,created_at&order=created_at.desc&limit=300"),
  ])
  const userIds = seats.rows.map((row) => cell(row, "user_id")).filter(Boolean)
  const onboarding = await loadOnboarding(userIds)
  const view = buildBetaClientView({
    seats: seats.rows,
    onboarding: onboarding.rows,
    notes: notes ?? [],
    sessions: sessions ?? [],
  })
  const adjustments: { table: string; rows: OfficeRow[] }[] = []
  for (const table of OPTIONAL_OWNER_TABLES) {
    const rows = await deskRowsMaybe(table, "select=*&limit=50")
    if (rows) adjustments.push({ table, rows })
  }
  return {
    ...view,
    seatsUnavailable: seats.unavailable,
    notesUnavailable: notes === null,
    sessionsUnavailable: sessions === null,
    onboardingUnavailable: onboarding.unavailable,
    adjustments,
  }
}

export async function emailsForUsers(userIds: string[]) {
  const found = new Map<string, string>()
  if (!(await ownerOpen())) return found
  const filter = userFilter(userIds)
  if (!filter) return found
  const rows =
    (await deskRowsMaybe("seats", `select=user_id,email,is_beta,source&${filter}&limit=200`)) ??
    (await deskRowsMaybe("seats", `select=user_id,email,source&${filter}&limit=200`)) ??
    []
  for (const row of rows) {
    const id = cell(row, "user_id")
    const email = cell(row, "email")
    if (id && email) found.set(id, email)
  }
  return found
}
