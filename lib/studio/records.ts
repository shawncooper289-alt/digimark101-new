import { adsConnectorId, connectorView, type Env } from "@/lib/studio/connectors"
import { decideOutbox, queueOutbox, type OutboxStatus } from "@/lib/studio/outbox"

export class RecordFailure extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

export type ColumnKind = "text" | "textarea" | "number" | "select"

export type Column = {
  name: string
  label: string
  kind: ColumnKind
  options?: readonly string[]
  required?: boolean
  max?: number
}

export type RecordDeskSpec = {
  id: string
  title: string
  lede: string
  table: string
  select: string
  columns: Column[]
  defaults?: Record<string, string | number>
  filter?: { column: string; value: string }
  force?: Record<string, string>
  queue?: { connector: string; action: string }
  queuedStatus?: { column: string; value: string }
}

export type Row = Record<string, unknown>

export type ListedRow = { id: string; title: string; meta: string; status?: string; values: Record<string, string> }

export type Store = {
  list(spec: RecordDeskSpec, ownerId: string): Promise<Row[]>
  insert(table: string, row: Row, select: string): Promise<Row>
  update(table: string, id: string, ownerId: string, patch: Row, select: string): Promise<Row | null>
  remove(table: string, id: string, ownerId: string): Promise<void>
  listOutbox(ownerId: string, desk: string): Promise<Row[]>
  insertOutbox(row: Row): Promise<Row>
  updateOutbox(id: string, ownerId: string, patch: Row): Promise<Row | null>
  count(table: string, ownerId: string): Promise<number | null>
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const text = (row: Row, key: string) => (typeof row[key] === "string" ? row[key] : "")

export const RECORD_DESKS: Record<string, RecordDeskSpec> = {
  websites: {
    id: "websites",
    title: "Websites",
    lede: "Site records for this workspace. Saving one does not host it or publish a domain.",
    table: "sites",
    select: "id,name,path,headline,status,created_at",
    columns: [
      { name: "name", label: "Name", kind: "text", required: true, max: 140 },
      { name: "path", label: "Path", kind: "text", max: 120 },
      { name: "headline", label: "Headline", kind: "text", max: 180 },
    ],
    defaults: { status: "draft" },
    force: { status: "draft" },
  },
  landing_pages: {
    id: "landing_pages",
    title: "Landing pages",
    lede: "A landing page is copy stored here. It is not a live URL until a host is connected, and none is called from this desk.",
    table: "landing_pages",
    select: "id,name,path,headline,body,status,site_id,created_at",
    columns: [
      { name: "name", label: "Name", kind: "text", required: true, max: 140 },
      { name: "path", label: "Path", kind: "text", max: 120 },
      { name: "headline", label: "Headline", kind: "text", max: 180 },
      { name: "body", label: "Page copy", kind: "textarea", max: 8000 },
      { name: "site_id", label: "Website id", kind: "text", max: 80 },
    ],
    defaults: { status: "draft" },
  },
  sms: {
    id: "sms",
    title: "SMS",
    lede: "Write the text and keep it on this workspace. Queueing it does not text anyone.",
    table: "campaigns",
    select: "id,name,channel,status,brief,created_at",
    columns: [
      { name: "name", label: "Name", kind: "text", required: true, max: 140 },
      { name: "brief", label: "Message", kind: "textarea", required: true, max: 1600 },
    ],
    defaults: { channel: "sms", status: "draft" },
    filter: { column: "channel", value: "sms" },
    force: { channel: "sms", status: "draft" },
    queue: { connector: "sms", action: "send" },
  },
  sequences: {
    id: "sequences",
    title: "Email sequence steps",
    lede: "Steps belong to an email campaign in this workspace. Queueing a step does not email anyone.",
    table: "email_sequence_steps",
    select: "id,campaign_id,position,subject,body,wait_days,status,created_at",
    columns: [
      { name: "campaign_id", label: "Campaign id", kind: "text", required: true, max: 80 },
      { name: "position", label: "Step number", kind: "number" },
      { name: "subject", label: "Subject", kind: "text", required: true, max: 180 },
      { name: "body", label: "Body", kind: "textarea", required: true, max: 8000 },
      { name: "wait_days", label: "Days after the previous step", kind: "number" },
    ],
    defaults: { status: "draft", position: 1, wait_days: 0 },
    queue: { connector: "email", action: "send" },
  },
  content: {
    id: "content",
    title: "Content",
    lede: "Posts, articles, scripts, and captions saved for this workspace. Nothing here is published.",
    table: "content_items",
    select: "id,title,kind,body,status,created_at",
    columns: [
      { name: "title", label: "Title", kind: "text", required: true, max: 180 },
      { name: "kind", label: "Kind", kind: "select", options: ["post", "article", "script", "caption"], required: true },
      { name: "body", label: "Body", kind: "textarea", required: true, max: 8000 },
    ],
    defaults: { status: "draft", kind: "post" },
  },
  membership_plans: {
    id: "membership_plans",
    title: "Membership plans",
    lede: "Plans your customers could join. Opening a plan does not bill anyone. DigiMark101’s own PayPal plans stay on the pricing page.",
    table: "membership_plans",
    select: "id,name,description,amount_cents,interval_key,status,created_at",
    columns: [
      { name: "name", label: "Name", kind: "text", required: true, max: 140 },
      { name: "description", label: "What is included", kind: "textarea", max: 2000 },
      { name: "amount_cents", label: "Price in cents", kind: "number", required: true },
      { name: "interval_key", label: "Interval", kind: "select", options: ["once", "month", "year"], required: true },
      { name: "status", label: "Status", kind: "select", options: ["draft", "open", "closed"] },
    ],
    defaults: { status: "draft", interval_key: "month", amount_cents: 0 },
  },
  membership_enrollments: {
    id: "membership_enrollments",
    title: "Membership roster",
    lede: "People listed on a plan. Listed does not mean they paid. Requesting payment only writes the outbox.",
    table: "membership_enrollments",
    select: "id,plan_id,contact_id,contact_name,status,created_at",
    columns: [
      { name: "plan_id", label: "Plan id", kind: "text", required: true, max: 80 },
      { name: "contact_name", label: "Person", kind: "text", required: true, max: 140 },
      { name: "contact_id", label: "Contact id", kind: "text", max: 80 },
      { name: "status", label: "Roster status", kind: "select", options: ["invited", "listed", "cancelled"] },
    ],
    defaults: { status: "invited" },
    queue: { connector: "payments", action: "charge" },
  },
  courses: {
    id: "courses",
    title: "Courses",
    lede: "Course shells for this workspace. Ready means the outline is saved. It does not enroll a stranger or host a classroom.",
    table: "courses",
    select: "id,name,summary,status,created_at",
    columns: [
      { name: "name", label: "Name", kind: "text", required: true, max: 140 },
      { name: "summary", label: "Summary", kind: "textarea", max: 2000 },
      { name: "status", label: "Status", kind: "select", options: ["draft", "ready"] },
    ],
    defaults: { status: "draft" },
  },
  course_lessons: {
    id: "course_lessons",
    title: "Lessons",
    lede: "Lessons belong to a course in this workspace.",
    table: "course_lessons",
    select: "id,course_id,title,body,position,created_at",
    columns: [
      { name: "course_id", label: "Course id", kind: "text", required: true, max: 80 },
      { name: "title", label: "Title", kind: "text", required: true, max: 180 },
      { name: "body", label: "Lesson", kind: "textarea", max: 8000 },
      { name: "position", label: "Order", kind: "number" },
    ],
    defaults: { position: 1 },
  },
  course_enrollments: {
    id: "course_enrollments",
    title: "Course roster",
    lede: "People listed on a course. This does not email them or take payment.",
    table: "course_enrollments",
    select: "id,course_id,contact_id,contact_name,status,created_at",
    columns: [
      { name: "course_id", label: "Course id", kind: "text", required: true, max: 80 },
      { name: "contact_name", label: "Person", kind: "text", required: true, max: 140 },
      { name: "contact_id", label: "Contact id", kind: "text", max: 80 },
      { name: "status", label: "Status", kind: "select", options: ["listed", "removed"] },
    ],
    defaults: { status: "listed" },
  },
  youtube: {
    id: "youtube",
    title: "YouTube",
    lede: "Titles, descriptions, and scripts saved here. Queueing one does not upload it.",
    table: "youtube_videos",
    select: "id,title,description,script,status,created_at",
    columns: [
      { name: "title", label: "Title", kind: "text", required: true, max: 180 },
      { name: "description", label: "Description", kind: "textarea", max: 4000 },
      { name: "script", label: "Script", kind: "textarea", max: 8000 },
    ],
    defaults: { status: "draft" },
    queue: { connector: "youtube", action: "upload" },
    queuedStatus: { column: "status", value: "queued" },
  },
  phone: {
    id: "phone",
    title: "Phone",
    lede: "A call log for this workspace. An outbound row can wait in the outbox. Nothing is dialed.",
    table: "phone_calls",
    select: "id,contact_name,contact_id,direction,purpose,notes,status,created_at",
    columns: [
      { name: "contact_name", label: "Person", kind: "text", required: true, max: 140 },
      { name: "contact_id", label: "Contact id", kind: "text", max: 80 },
      { name: "direction", label: "Direction", kind: "select", options: ["in", "out"], required: true },
      { name: "purpose", label: "Purpose", kind: "text", max: 180 },
      { name: "notes", label: "Notes", kind: "textarea", max: 4000 },
    ],
    defaults: { direction: "out", status: "logged" },
    queue: { connector: "phone", action: "call" },
    queuedStatus: { column: "status", value: "queued" },
  },
  ad_campaigns: {
    id: "ad_campaigns",
    title: "Ads",
    lede: "Ad plans for this workspace. The budget is a number you typed. Nothing is spent.",
    table: "ad_campaigns",
    select: "id,name,network,objective,daily_budget_cents,status,created_at",
    columns: [
      { name: "name", label: "Name", kind: "text", required: true, max: 140 },
      { name: "network", label: "Network", kind: "select", options: ["meta", "google", "tiktok", "other"], required: true },
      { name: "objective", label: "Objective", kind: "text", max: 180 },
      { name: "daily_budget_cents", label: "Planned daily budget in cents", kind: "number" },
    ],
    defaults: { network: "meta", status: "draft", daily_budget_cents: 0 },
    queue: { connector: "ads_meta", action: "publish" },
  },
  ad_creatives: {
    id: "ad_creatives",
    title: "Ad creatives",
    lede: "Headlines and body copy linked to an ad plan. Saving one does not publish it.",
    table: "ad_creatives",
    select: "id,campaign_id,headline,body,status,created_at",
    columns: [
      { name: "campaign_id", label: "Ad plan id", kind: "text", required: true, max: 80 },
      { name: "headline", label: "Headline", kind: "text", required: true, max: 180 },
      { name: "body", label: "Body", kind: "textarea", max: 4000 },
    ],
    defaults: { status: "draft" },
  },
  affiliates: {
    id: "affiliates",
    title: "Affiliates",
    lede: "Partner names, codes, and links you keep for this workspace. Clicks and payouts are not counted here.",
    table: "workspace_affiliates",
    select: "id,name,code,href,notes,created_at",
    columns: [
      { name: "name", label: "Partner", kind: "text", required: true, max: 140 },
      { name: "code", label: "Code", kind: "text", max: 80 },
      { name: "href", label: "Link", kind: "text", max: 400 },
      { name: "notes", label: "Notes", kind: "textarea", max: 2000 },
    ],
  },
}

export const recordDeskIds = Object.keys(RECORD_DESKS)

const uuidColumns = new Set(["site_id", "campaign_id", "contact_id", "plan_id", "course_id"])

export function deskSpec(id: string) {
  return RECORD_DESKS[id] ?? null
}

function clip(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

function buildPatch(spec: RecordDeskSpec, args: Row, partial: boolean) {
  const patch: Row = {}
  for (const column of spec.columns) {
    const raw = args[column.name]
    if (partial && (raw === undefined || raw === null)) continue
    if (column.kind === "number") {
      const blank = raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "")
      if (blank) {
        const hasDefault = spec.defaults !== undefined && column.name in spec.defaults
        if (column.required && !partial && !hasDefault) throw new RecordFailure(`${column.label} needs a number.`)
        continue
      }
      const parsed = typeof raw === "number" ? raw : Number(raw)
      if (!Number.isFinite(parsed)) throw new RecordFailure(`${column.label} needs a number.`)
      const whole = Math.round(parsed)
      if (column.name === "position" && whole < 1) throw new RecordFailure("The order has to be at least 1.")
      if (whole < 0 || whole > 100_000_000) throw new RecordFailure(`${column.label} is out of range.`)
      patch[column.name] = whole
      continue
    }
    const textValue = clip(raw, column.max ?? 500)
    if (!textValue && column.kind === "select" && column.options?.[0]) {
      patch[column.name] = column.options[0]
      continue
    }
    if (column.required && textValue.length < 1) throw new RecordFailure(`${column.label} is required.`)
    if (!textValue && !column.required) {
      if (partial && raw !== undefined && raw !== null) patch[column.name] = uuidColumns.has(column.name) ? null : ""
      continue
    }
    if (column.kind === "select" && column.options && !column.options.includes(textValue)) {
      throw new RecordFailure(`${column.label} is not one of the choices.`)
    }
    if (uuidColumns.has(column.name)) {
      if (!uuid.test(textValue)) throw new RecordFailure(`${column.label} has to be the id from the linked record.`)
    }
    if (column.name === "href" && textValue && !/^https?:\/\//i.test(textValue)) {
      throw new RecordFailure("The link has to start with http:// or https://.")
    }
    patch[column.name] = textValue
  }
  return patch
}

function present(row: Row, spec: RecordDeskSpec): ListedRow {
  const title = text(row, "name") || text(row, "title") || text(row, "subject") || text(row, "headline") || text(row, "contact_name") || spec.title
  const bits = [text(row, "status"), text(row, "kind"), text(row, "channel"), text(row, "network"), text(row, "direction"), text(row, "contact_name")]
  for (const column of spec.columns) {
    if (uuidColumns.has(column.name) && text(row, column.name)) bits.push(`${column.name} ${text(row, column.name)}`)
  }
  if (typeof row.amount_cents === "number") bits.push(`${row.amount_cents} cents`)
  if (typeof row.daily_budget_cents === "number") bits.push(`planned ${row.daily_budget_cents} cents, not spent`)
  const values: Record<string, string> = {}
  for (const column of spec.columns) {
    const raw = row[column.name]
    if (typeof raw === "number" && Number.isFinite(raw)) values[column.name] = String(raw)
    else if (typeof raw === "string") values[column.name] = raw
  }
  return { id: text(row, "id"), title, meta: bits.filter(Boolean).join(" · "), status: text(row, "status") || undefined, values }
}

function connectorFor(spec: RecordDeskSpec, row: Row | null, env: Env) {
  if (!spec.queue) return null
  const id = spec.id === "ad_campaigns" ? adsConnectorId(text(row ?? {}, "network") || "meta") : spec.queue.connector
  return connectorView(id, env)
}

export async function listRecords(store: Store, ownerId: string, deskId: string) {
  const spec = deskSpec(deskId)
  if (!spec) throw new RecordFailure("That desk is not available.", 404)
  const data = await store.list(spec, ownerId)
  const rows = data.map((row) => present(row, spec))
  return { rows, summary: rows.length ? `${rows.length} saved on ${spec.title}.` : `${spec.title} has no rows yet.` }
}

export async function createRecord(store: Store, ownerId: string, deskId: string, args: Row) {
  const spec = deskSpec(deskId)
  if (!spec) throw new RecordFailure("That desk is not available.", 404)
  const patch = { ...spec.defaults, ...buildPatch(spec, args, false), ...spec.force, owner_id: ownerId }
  const saved = await store.insert(spec.table, patch, spec.select)
  const row = present(saved, spec)
  return { rows: [row], summary: `${row.title} is saved on ${spec.title}. Nothing was sent or charged.` }
}

export async function updateRecord(store: Store, ownerId: string, deskId: string, args: Row) {
  const spec = deskSpec(deskId)
  if (!spec) throw new RecordFailure("That desk is not available.", 404)
  const id = clip(args.id, 80)
  if (!uuid.test(id)) throw new RecordFailure("Pick a saved row.")
  const patch = { ...buildPatch(spec, args, true), ...spec.force }
  const saved = await store.update(spec.table, id, ownerId, patch, spec.select)
  if (!saved) throw new RecordFailure("That row is not in this workspace.", 404)
  const row = present(saved, spec)
  return { rows: [row], summary: `${row.title} is updated. Nothing was sent or charged.` }
}

export async function deleteRecord(store: Store, ownerId: string, deskId: string, args: Row) {
  const spec = deskSpec(deskId)
  if (!spec) throw new RecordFailure("That desk is not available.", 404)
  const id = clip(args.id, 80)
  if (!uuid.test(id)) throw new RecordFailure("Pick a saved row.")
  await store.remove(spec.table, id, ownerId)
  return { rows: [], summary: "Deleted from this workspace. Nothing outside this workspace was changed." }
}

export async function queueRecord(store: Store, ownerId: string, deskId: string, args: Row, env: Env) {
  const spec = deskSpec(deskId)
  if (!spec?.queue) throw new RecordFailure("This desk does not queue an outside action.", 400)
  const id = clip(args.id, 80)
  if (!uuid.test(id)) throw new RecordFailure("Pick a saved row.")
  const found = (await store.list(spec, ownerId)).find((row) => text(row, "id") === id)
  if (!found) throw new RecordFailure("That row is not in this workspace.", 404)
  const view = connectorFor(spec, found, env)
  const decision = queueOutbox(Boolean(view?.connected))
  const saved = await store.insertOutbox({
    owner_id: ownerId,
    desk: spec.id,
    action: spec.queue.action,
    record_id: id,
    summary: decision.summary,
    status: decision.status,
    detail: { connector: view?.id ?? spec.queue.connector, missing: view?.missing ?? [] },
  })
  if (spec.queuedStatus && decision.status !== "not_connected") {
    await store.update(spec.table, id, ownerId, { [spec.queuedStatus.column]: spec.queuedStatus.value }, spec.select)
  }
  return {
    rows: [{ id: text(saved, "id"), title: present(found, spec).title, meta: decision.status }],
    summary: decision.summary,
  }
}

export async function approveOutbox(store: Store, ownerId: string, args: Row, env: Env) {
  const id = clip(args.id, 80)
  if (!uuid.test(id)) throw new RecordFailure("Pick an outbox row.")
  const decisionName = args.decision === "reject" ? "reject" : "approve"
  const existing = (await store.listOutbox(ownerId, "")).find((row) => text(row, "id") === id)
  if (!existing) throw new RecordFailure("That outbox row is not in this workspace.", 404)
  const desk = deskSpec(text(existing, "desk"))
  const recordId = text(existing, "record_id")
  const record = desk && recordId ? (await store.list(desk, ownerId)).find((row) => text(row, "id") === recordId) ?? null : null
  const view = desk ? connectorFor(desk, record, env) : null
  const decision = decideOutbox(decisionName, Boolean(view?.connected))
  const saved = await store.updateOutbox(id, ownerId, { status: decision.status, summary: decision.summary })
  if (!saved) throw new RecordFailure("That outbox row is not in this workspace.", 404)
  return {
    rows: [{ id, title: text(existing, "desk"), meta: decision.status }],
    summary: decision.summary,
  }
}

export async function listOutboxRows(store: Store, ownerId: string, deskId: string) {
  const data = await store.listOutbox(ownerId, deskId)
  return data.map((row) => ({
    id: text(row, "id"),
    title: `${text(row, "action")} · ${text(row, "record_id")}`,
    meta: text(row, "summary"),
    status: text(row, "status") as OutboxStatus,
  }))
}

export function connectorForDesk(deskId: string, env: Env) {
  const spec = deskSpec(deskId)
  if (!spec?.queue) return null
  return connectorView(spec.queue.connector, env)
}

export function memoryStore(): Store & { tables: Map<string, Row[]> } {
  const tables = new Map<string, Row[]>()
  const bucket = (table: string) => {
    const found = tables.get(table)
    if (found) return found
    const next: Row[] = []
    tables.set(table, next)
    return next
  }
  return {
    tables,
    async list(spec, ownerId) {
      return bucket(spec.table).filter((row) => row.owner_id === ownerId && (!spec.filter || row[spec.filter.column] === spec.filter.value))
    },
    async insert(table, row) {
      const saved = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row }
      bucket(table).unshift(saved)
      return saved
    },
    async update(table, id, ownerId, patch) {
      const row = bucket(table).find((item) => item.id === id && item.owner_id === ownerId)
      if (!row) return null
      Object.assign(row, patch)
      return row
    },
    async remove(table, id, ownerId) {
      const rows = bucket(table)
      const index = rows.findIndex((item) => item.id === id && item.owner_id === ownerId)
      if (index >= 0) rows.splice(index, 1)
    },
    async listOutbox(ownerId, desk) {
      return bucket("studio_outbox").filter((row) => row.owner_id === ownerId && (!desk || row.desk === desk))
    },
    async insertOutbox(row) {
      const saved = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row }
      bucket("studio_outbox").unshift(saved)
      return saved
    },
    async updateOutbox(id, ownerId, patch) {
      const row = bucket("studio_outbox").find((item) => item.id === id && item.owner_id === ownerId)
      if (!row) return null
      Object.assign(row, patch)
      return row
    },
    async count(table, ownerId) {
      return bucket(table).filter((row) => row.owner_id === ownerId).length
    },
  }
}

export const COUNT_TABLES = [
  ["sites", "Websites"],
  ["landing_pages", "Landing pages"],
  ["campaigns", "Campaigns"],
  ["email_sequence_steps", "Sequence steps"],
  ["content_items", "Content"],
  ["membership_plans", "Membership plans"],
  ["membership_enrollments", "Membership roster"],
  ["courses", "Courses"],
  ["course_lessons", "Lessons"],
  ["course_enrollments", "Course roster"],
  ["youtube_videos", "YouTube"],
  ["phone_calls", "Phone"],
  ["ad_campaigns", "Ads"],
  ["ad_creatives", "Ad creatives"],
  ["workspace_affiliates", "Affiliates"],
  ["studio_outbox", "Outbox"],
] as const

export async function countWorkspace(store: Store, ownerId: string) {
  const rows: ListedRow[] = []
  for (const [table, label] of COUNT_TABLES) {
    const count = await store.count(table, ownerId)
    rows.push({
      id: table,
      title: label,
      meta: count === null ? "Apply supabase/migrations/20261202_studio_desks.sql before this count." : String(count),
      values: {},
    })
  }
  return { rows, summary: "Counts of saved rows. A missing table is named instead of shown as zero." }
}
