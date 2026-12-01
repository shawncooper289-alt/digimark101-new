const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const vm = require("node:vm")
const ts = require("typescript")

function load(file, requireImpl) {
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const module = { exports: {} }
  vm.runInNewContext(code, { exports: module.exports, module, require: requireImpl, crypto, process })
  return module.exports
}

function studioRequire(id) {
  const spec = String(id)
  if (spec.includes("studio/records")) return load("lib/studio/records.ts", studioRequire)
  if (spec.includes("studio/connectors")) return load("lib/studio/connectors.ts", studioRequire)
  if (spec.includes("studio/outbox")) return load("lib/studio/outbox.ts", studioRequire)
  if (spec.includes("studio/access")) return load("lib/studio/access.ts", studioRequire)
  if (spec.includes("studio/apps")) return load("lib/studio/apps.ts", studioRequire)
  if (spec.includes("tools/registry")) return load("lib/ava/tools/registry.ts", studioRequire)
  throw new Error(spec)
}

const records = load("lib/studio/records.ts", studioRequire)
const connectors = load("lib/studio/connectors.ts", studioRequire)
const outbox = load("lib/studio/outbox.ts", studioRequire)
const access = load("lib/studio/access.ts", studioRequire)
const apps = load("lib/studio/apps.ts", studioRequire)

const required = [
  "contacts", "pipeline", "inbox", "calendar", "websites", "landing_pages", "funnels", "forms",
  "email", "sms", "content", "social", "team", "workflows", "invoices", "reputation",
  "memberships", "courses", "youtube", "phone", "ads", "reports", "affiliates",
]

test("every required desk is in the registry with a route", () => {
  for (const id of required) {
    const app = apps.appById(id)
    assert.ok(app, id)
    assert.equal(app.route.startsWith("/studio"), true, id)
    assert.equal(/coming soon/i.test(app.description), false, id)
    if (id === "team") continue
    const route = app.route === "/studio" ? "app/(workspace)/studio/page.tsx" : `app/(workspace)/studio/${app.route.slice("/studio/".length)}/page.tsx`
    assert.equal(fs.existsSync(route), true, route)
  }
  assert.equal(apps.appById("team").route, "/studio/team")
  assert.equal(fs.existsSync("app/(workspace)/studio/team/page.tsx"), false)
})

test("seats follow the existing owner, admin, and member roles", () => {
  const guest = apps.visibleApps(access.seatFor({ founder: false, signedIn: false, roles: [] }), false).map((app) => app.id)
  const member = apps.visibleApps(access.seatFor({ founder: false, signedIn: true, roles: ["member"] }), false).map((app) => app.id)
  const admin = apps.visibleApps(access.seatFor({ founder: false, signedIn: true, roles: ["admin"] }), false).map((app) => app.id)
  const account = apps.visibleApps(access.seatFor({ founder: false, signedIn: true, roles: [] }), false).map((app) => app.id)
  const founder = apps.visibleApps(access.seatFor({ founder: true, signedIn: true, roles: [] }), true).map((app) => app.id)
  for (const hidden of ["phone", "ads", "team", "backend"]) assert.equal(guest.includes(hidden), false, hidden)
  assert.equal(guest.includes("contacts"), true)
  assert.equal(guest.includes("websites"), true)
  assert.equal(member.includes("contacts"), true)
  assert.equal(member.includes("phone"), false)
  assert.equal(member.includes("ads"), false)
  assert.equal(admin.includes("ads"), true)
  assert.equal(admin.includes("phone"), true)
  assert.equal(admin.includes("team"), false)
  assert.equal(account.includes("invoices"), true)
  assert.equal(account.includes("team"), false)
  assert.equal(founder.includes("team"), true)
  assert.equal(founder.includes("backend"), true)
  assert.equal(founder.includes("contacts"), true)
})

test("each new desk can save, update, and delete its own row", async () => {
  const owner = "owner-1"
  for (const id of records.recordDeskIds) {
    const store = records.memoryStore()
    const created = await records.createRecord(store, owner, id, sample(id))
    assert.equal(created.rows.length, 1, id)
    assert.match(created.summary, /saved|Nothing was sent/i)
    const listed = await records.listRecords(store, owner, id)
    assert.equal(listed.rows.length, 1, id)
    assert.equal(listed.rows[0].id, created.rows[0].id)
    const updated = await records.updateRecord(store, owner, id, { ...sample(id), id: created.rows[0].id, name: "Updated name", title: "Updated name", headline: "Updated headline", subject: "Updated subject", contact_name: "Updated person" })
    assert.match(updated.rows[0].title, /Updated/)
    await records.deleteRecord(store, owner, id, { id: created.rows[0].id })
    const after = await records.listRecords(store, owner, id)
    assert.equal(after.rows.length, 0, id)
    const other = records.memoryStore()
    await records.createRecord(other, "someone-else", id, sample(id))
    const hidden = await records.listRecords(other, owner, id)
    assert.equal(hidden.rows.length, 0, id)
  }
})

test("sms stays on the sms channel and websites stay drafts", async () => {
  const store = records.memoryStore()
  await records.createRecord(store, "owner-1", "sms", { name: "Reminder", brief: "Hello from the shop." })
  const row = store.tables.get("campaigns")[0]
  assert.equal(row.channel, "sms")
  assert.equal(row.status, "draft")
  await records.createRecord(store, "owner-1", "websites", { name: "Home", path: "/", headline: "Start here" })
  const site = store.tables.get("sites")[0]
  assert.equal(site.status, "draft")
})

test("a queued action is never marked delivered", async () => {
  const store = records.memoryStore()
  const created = await records.createRecord(store, "owner-1", "sms", { name: "Reminder", brief: "Hello from the shop." })
  const missing = await records.queueRecord(store, "owner-1", "sms", { id: created.rows[0].id }, {})
  assert.equal(missing.rows[0].meta, "not_connected")
  assert.match(missing.summary, /not connected/i)
  assert.equal(missing.rows[0].meta === "sent", false)

  const ready = connectors.connectorView("sms", {
    TWILIO_ACCOUNT_SID: "present",
    TWILIO_AUTH_TOKEN: "present",
    TWILIO_FROM_NUMBER: "present",
  })
  assert.equal(ready.connected, true)
  assert.equal(JSON.stringify(ready).includes("present"), false)
  const held = await records.queueRecord(store, "owner-1", "sms", { id: created.rows[0].id }, {
    TWILIO_ACCOUNT_SID: "present",
    TWILIO_AUTH_TOKEN: "present",
    TWILIO_FROM_NUMBER: "present",
  })
  assert.equal(held.rows[0].meta, "pending_approval")
  const approved = await records.approveOutbox(store, "owner-1", { id: held.rows[0].id, decision: "approve" }, {
    TWILIO_ACCOUNT_SID: "present",
    TWILIO_AUTH_TOKEN: "present",
    TWILIO_FROM_NUMBER: "present",
  })
  assert.equal(approved.rows[0].meta, "approved_held")
  assert.match(approved.summary, /not delivered/i)
  const rejected = await records.approveOutbox(store, "owner-1", { id: missing.rows[0].id, decision: "reject" }, {})
  assert.equal(rejected.rows[0].meta, "rejected")
  for (const row of store.tables.get("studio_outbox")) {
    assert.notEqual(row.status, "sent")
    assert.equal(["pending_approval", "not_connected", "approved_held", "rejected"].includes(row.status), true)
  }
})

test("approval cannot deliver when the key is missing", async () => {
  const store = records.memoryStore()
  const created = await records.createRecord(store, "owner-1", "phone", { contact_name: "Jordan", direction: "out", purpose: "Follow up" })
  const queued = await records.queueRecord(store, "owner-1", "phone", { id: created.rows[0].id }, { TWILIO_ACCOUNT_SID: "only-one" })
  const decided = await records.approveOutbox(store, "owner-1", { id: queued.rows[0].id, decision: "approve" }, {})
  assert.equal(decided.rows[0].meta, "not_connected")
  assert.equal(outbox.queueOutbox(false).status, "not_connected")
  assert.equal(outbox.decideOutbox("approve", true).status, "approved_held")
})

test("linked rows keep the parent id and reject a bad link", async () => {
  const store = records.memoryStore()
  const course = await records.createRecord(store, "owner-1", "courses", { name: "Offer school", summary: "Four lessons." })
  const lesson = await records.createRecord(store, "owner-1", "course_lessons", { course_id: course.rows[0].id, title: "The offer", body: "Say it in one sentence.", position: 1 })
  assert.match(lesson.rows[0].meta, new RegExp(course.rows[0].id))
  await assert.rejects(() => records.createRecord(store, "owner-1", "course_lessons", { course_id: "not-an-id", title: "Nope", body: "No." }), /id/)
  await assert.rejects(() => records.createRecord(store, "owner-1", "affiliates", { name: "Partner", href: "javascript:alert(1)" }), /http/)
})

test("clearing an optional field removes it and an omitted field stays", async () => {
  const store = records.memoryStore()
  const parent = "11111111-1111-4111-8111-111111111111"
  const created = await records.createRecord(store, "owner-1", "landing_pages", {
    name: "Offer",
    path: "/offer",
    headline: "Hello",
    body: "Copy",
    site_id: parent,
  })
  const id = created.rows[0].id
  await records.updateRecord(store, "owner-1", "landing_pages", { id, headline: "", site_id: "" })
  const row = store.tables.get("landing_pages")[0]
  assert.equal(row.headline, "")
  assert.equal(row.site_id, null)
  assert.equal(row.body, "Copy")
  assert.equal(row.path, "/offer")
  await records.updateRecord(store, "owner-1", "landing_pages", { id, name: "Renamed" })
  assert.equal(store.tables.get("landing_pages")[0].name, "Renamed")
  assert.equal(store.tables.get("landing_pages")[0].body, "Copy")
})

test("a blank order stays at 1 and zero is refused", async () => {
  const store = records.memoryStore()
  const parent = "11111111-1111-4111-8111-111111111111"
  const created = await records.createRecord(store, "owner-1", "course_lessons", { course_id: parent, title: "One", body: "Text", position: "" })
  assert.equal(created.rows[0].values.position, "1")
  await assert.rejects(() => records.createRecord(store, "owner-1", "sequences", { campaign_id: parent, subject: "Hi", body: "There", position: "0" }), /at least 1/)
})

test("the founder reads the selected workspace and a member cannot switch", () => {
  const client = "22222222-2222-4222-8222-222222222222"
  assert.equal(access.deskOwnerId({ userId: "founder", founder: true, requested: client }), client)
  assert.equal(access.deskOwnerId({ userId: "founder", founder: true, requested: "" }), "founder")
  assert.equal(access.deskOwnerId({ userId: "founder", founder: true, requested: "not-a-uuid" }), "founder")
  assert.equal(access.deskOwnerId({ userId: "member", founder: false, requested: client }), "member")
})

test("records.update advertises the fields it writes", () => {
  const registry = load("lib/ava/tools/registry.ts", studioRequire)
  const update = registry.toolByName("records.update")
  for (const key of ["name", "title", "body", "brief", "subject", "headline", "position"]) {
    assert.ok(update.properties[key], key)
  }
  assert.equal(update.required.includes("id"), true)
})

test("the migration is additive and has no delivered status", () => {
  const sql = fs.readFileSync("supabase/migrations/20261202_studio_desks.sql", "utf8")
  for (const table of ["landing_pages", "email_sequence_steps", "content_items", "membership_plans", "membership_enrollments", "courses", "course_lessons", "course_enrollments", "youtube_videos", "phone_calls", "ad_campaigns", "ad_creatives", "workspace_affiliates", "studio_outbox"]) {
    assert.match(sql, new RegExp(`create table if not exists public.${table}`))
  }
  assert.match(sql, /can_access_workspace/)
  assert.match(sql, /is not called from this file|does not call a provider/i)
  assert.equal(/drop table/i.test(sql), false)
  assert.equal(/'sent'/.test(sql), false)
  assert.match(sql, /'pending_approval', 'not_connected', 'approved_held', 'rejected'/)
})

function sample(id) {
  const courseId = "11111111-1111-4111-8111-111111111111"
  const rows = {
    websites: { name: "Home", path: "/", headline: "Start here" },
    landing_pages: { name: "Offer", path: "/offer", headline: "One offer", body: "The next step is a conversation." },
    sms: { name: "Reminder", brief: "Hello from the shop." },
    sequences: { campaign_id: courseId, position: 1, subject: "Hello", body: "Here is the note.", wait_days: 2 },
    content: { title: "Post", kind: "post", body: "One useful point." },
    membership_plans: { name: "Studio club", description: "One call a month.", amount_cents: 4900, interval_key: "month" },
    membership_enrollments: { plan_id: courseId, contact_name: "Jordan" },
    courses: { name: "Offer school", summary: "Four lessons." },
    course_lessons: { course_id: courseId, title: "The offer", body: "Say it in one sentence.", position: 1 },
    course_enrollments: { course_id: courseId, contact_name: "Jordan" },
    youtube: { title: "How the offer works", description: "A plain description.", script: "Start with the problem." },
    phone: { contact_name: "Jordan", direction: "in", purpose: "Question", notes: "Asked about timing." },
    ad_campaigns: { name: "Search", network: "google", objective: "Calls", daily_budget_cents: 2000 },
    ad_creatives: { campaign_id: courseId, headline: "Book a time", body: "One sentence." },
    affiliates: { name: "Partner", code: "SHOP", href: "https://example.com/shop", notes: "No clicks are stored." },
  }
  return rows[id]
}
