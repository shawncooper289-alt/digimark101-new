const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const vm = require("node:vm")
const ts = require("typescript")

function load(file) {
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const exports = {}
  vm.runInNewContext(code, { exports, require: () => { throw new Error("unexpected import") } })
  return exports
}

const beta = load("avaskye-online/src/lib/beta-clients.ts")

test("beta seats are the beta flag or the beta source", () => {
  assert.equal(beta.isBetaSeat({ is_beta: true, source: "manual" }), true)
  assert.equal(beta.isBetaSeat({ is_beta: false, source: "beta" }), true)
  assert.equal(beta.isBetaSeat({ source: "paypal" }), false)
  assert.equal(beta.isBetaSeat({ is_beta: false, source: "manual" }), false)
})

test("onboarding summary counts filled fields and skips secret columns", () => {
  assert.equal(beta.summarySelectOmitsSecrets(beta.ONBOARDING_SUMMARY_SELECT), true)
  assert.equal(beta.summarySelectOmitsSecrets(beta.ONBOARDING_SUMMARY_SELECT_BASIC), true)
  for (const field of beta.HIDDEN_ONBOARDING_FIELDS) {
    assert.equal(beta.ONBOARDING_SUMMARY_SELECT.includes(field), false)
    assert.equal(beta.COMPLETENESS_FIELDS.includes(field), false)
  }
  const summary = beta.summarizeOnboarding({
    user_id: "user-1",
    onboarding_complete: true,
    business_name: "North Bakery",
    niche: "bakery",
    goals: "more Saturday orders",
    ein_tax_id: "12-3456789",
    personal_phone: "555-0100",
    business_address: "1 Main Street",
  })
  assert.equal(summary.complete, true)
  assert.equal(summary.businessName, "North Bakery")
  assert.equal(summary.filled, 3)
  assert.equal(summary.total, beta.COMPLETENESS_FIELDS.length)
  assert.equal(Object.hasOwn(summary, "ein_tax_id"), false)
  assert.equal(JSON.stringify(summary).includes("555-0100"), false)
  assert.equal(JSON.stringify(summary).includes("12-3456789"), false)
})

test("beta client cards attach notes and outcomes only for that seat", () => {
  const view = beta.buildBetaClientView({
    seats: [
      { id: "seat-1", email: "ada@example.com", status: "active", source: "beta", is_beta: true, plan_key: "monthly", user_id: "user-1", invite_sent_at: "2026-11-01" },
      { id: "seat-2", email: "paid@example.com", status: "active", source: "paypal", is_beta: false, user_id: "user-2" },
    ],
    onboarding: [{ user_id: "user-1", onboarding_complete: false, business_name: "Ada Co", niche: "coach" }],
    notes: [
      { id: "note-1", user_id: "user-1", body: "The calendar label is unclear", page: "/studio/calendar", created_at: "2026-11-02" },
      { id: "note-2", user_id: "user-9", body: "Orphan note", page: "studio", created_at: "2026-11-03" },
    ],
    sessions: [
      { user_id: "user-1", question_id: "goals", outcome: "completed", niche: "creator" },
      { user_id: "user-1", question_id: "email", outcome: "skipped", niche: "creator" },
      { user_id: "user-2", question_id: "goals", outcome: "completed", niche: "other" },
    ],
  })
  assert.equal(view.clients.length, 1)
  assert.equal(view.clients[0].email, "ada@example.com")
  assert.equal(view.clients[0].status, "active")
  assert.equal(view.clients[0].isBeta, true)
  assert.equal(view.clients[0].onboarding.businessName, "Ada Co")
  assert.equal(view.clients[0].notes.length, 1)
  assert.equal(view.clients[0].notes[0].body, "The calendar label is unclear")
  assert.equal(view.clients[0].outcomes.completed, 1)
  assert.equal(view.clients[0].outcomes.skipped, 1)
  assert.equal(view.clients[0].outcomes.niches.join(","), "creator")
  assert.equal(view.notesWithoutSeat.length, 1)
  assert.equal(view.notesWithoutSeat[0].userId, "user-9")
  assert.equal(JSON.stringify(view).includes("paid@example.com"), false)
})

test("activity queries are capped per account", () => {
  const query = beta.activityQuery("id,user_id,body", "user-1", beta.NOTES_PER_USER)
  assert.match(query, /user_id=eq\.user-1/)
  assert.match(query, /limit=40/)
  assert.equal(query.includes("limit=200"), false)
  assert.equal(beta.SESSIONS_PER_USER, 80)
})

test("office beta page stays behind the desk and does not add a public notes API", () => {
  const page = fs.readFileSync("avaskye-online/src/app/(desk)/beta/page.tsx", "utf8")
  const office = fs.readFileSync("avaskye-online/src/lib/beta-office.ts", "utf8")
  assert.match(page, /Beta clients/)
  assert.equal(page.includes("user_metadata"), false)
  assert.equal(office.includes("user_metadata"), false)
  assert.match(office, /OPTIONAL_OWNER_TABLES: readonly string\[\] = \[\]/)
  assert.equal(fs.existsSync("app/api/beta/office/route.ts"), false)
})
