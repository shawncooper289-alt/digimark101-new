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
  vm.runInNewContext(code, { exports: module.exports, module, require: requireImpl })
  return module.exports
}

const fields = load("lib/onboarding/fields.ts", () => {
  throw new Error("fields.ts has no imports")
})
const growth = load("lib/onboarding/growth-plan.ts", () => {
  throw new Error("growth-plan.ts has no imports")
})
const banned = load("lib/ava/banned-line.ts", () => {
  throw new Error("banned-line.ts has no imports")
})
const playbook = load("lib/ava/onboarding-playbook.ts", (id) => {
  const key = String(id)
  if (key.includes("banned-line")) return banned
  if (key.includes("site")) return { site: { url: "https://www.digimark101.com", email: "hi@digimark101.com" } }
  if (key.includes("fields")) return fields
  if (key.includes("growth-plan")) return growth
  throw new Error(key)
})
const questions = load("supabase/functions/beta-onboarding/questions.ts", (id) => {
  throw new Error(id)
})
const flow = load("supabase/functions/beta-onboarding/flow.ts", (id) => {
  const key = String(id)
  if (key.includes("questions")) return questions
  if (key.includes("growth-plan")) return growth
  if (key.includes("fields")) return fields
  throw new Error(key)
})

const USER = "11111111-1111-4111-8111-111111111111"
const active = { kind: "active", is_beta: true, source: "beta", status: "active" }
const pending = { kind: "pending", is_beta: true, source: "beta", status: "pending" }
const paid = { kind: "not_beta", is_beta: false, source: "paypal", status: "active" }

function memory(seat, values = {}, extra = {}) {
  let n = 0
  const state = {
    values: { ...values },
    skipped: [...(extra.skipped ?? [])],
    complete: extra.complete === true,
    adjustments: [],
  }
  const db = {
    async seat() {
      return { data: seat, error: null }
    },
    async profile() {
      return { data: { ...state.values, onboarding_complete: state.complete, skipped_fields: state.skipped }, error: null }
    },
    async saveProfile(patch) {
      if (patch.values) Object.assign(state.values, patch.values)
      if (patch.skipped) state.skipped = [...patch.skipped]
      if (patch.complete) state.complete = true
      return { error: null }
    },
    async addAdjustment(input) {
      n += 1
      const id = `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`
      state.adjustments.unshift({
        id,
        suggested_by: "seat_holder",
        field_names: input.field_names,
        current_value: input.current_value,
        proposed_value: input.proposed_value,
        note: input.note,
        status: input.status,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        resolved_at: input.status === "applied" ? new Date().toISOString() : null,
      })
      return { data: { id }, error: null }
    },
    async listAdjustments(status) {
      return { data: state.adjustments.filter((row) => !status || row.status === status), error: null }
    },
    async getAdjustment(id) {
      return { data: state.adjustments.find((row) => row.id === id) ?? null, error: null }
    },
    async setAdjustmentStatus(id, status) {
      const row = state.adjustments.find((item) => item.id === id)
      if (!row) return { data: null, error: { message: "conflict" } }
      row.status = status
      row.updated_at = new Date().toISOString()
      row.resolved_at = new Date().toISOString()
      return { data: row, error: null }
    },
    async applyAdjustment(id) {
      const row = state.adjustments.find((item) => item.id === id)
      if (!row) return { data: null, error: { message: "not_found" } }
      if (row.status === "applied") return { data: { unchanged: true }, error: null }
      if (row.status !== "pending" && row.status !== "accepted") {
        return { data: null, error: { message: "conflict" } }
      }
      for (const [key, value] of Object.entries(row.proposed_value)) {
        if (typeof value === "string" && value.trim()) state.values[key] = value
      }
      state.skipped = state.skipped.filter((field) => !Object.prototype.hasOwnProperty.call(row.proposed_value, field))
      row.status = "applied"
      row.resolved_at = new Date().toISOString()
      return { data: { unchanged: false }, error: null }
    },
  }
  return { db, state }
}

const handle = flow.handleBetaOnboarding

test("playbook questions and niche branches stay aligned with Ava", () => {
  assert.equal(questions.PLAYBOOK_QUESTIONS.length, playbook.ONBOARDING_PLAYBOOK.length)
  questions.PLAYBOOK_QUESTIONS.forEach((copy, index) => {
    const source = playbook.ONBOARDING_PLAYBOOK[index]
    assert.equal(copy.id, source.id)
    assert.equal(copy.ask, source.ask)
    assert.deepEqual([...copy.fields], [...source.fields])
    assert.deepEqual([...(copy.when ?? [])], [...(source.when ?? [])])
    assert.deepEqual([...copy.suggestions], [...source.suggestions])
  })
  for (const phrase of ["a bakery", "online store", "a coaching business", "a consultant", "I'm not sure yet", ""]) {
    assert.equal(flow.nicheBranch(phrase), playbook.nicheBranch(phrase || undefined))
  }
  for (const phrase of ["a bakery", "online store", "a coaching business"]) {
    const ids = playbook.visiblePlaybook(playbook.nicheBranch(phrase)).map((item) => item.id)
    assert.deepEqual(Array.from(flow.interviewIds(phrase)), [...ids, "business_email", "personal_phone", "business_phone"])
  }
  assert.equal(flow.interviewIds("online store").includes("booking_hours"), false)
  assert.equal(flow.interviewIds("online store").includes("service_area"), false)
  assert.equal(flow.interviewIds("a bakery").includes("booking_hours"), true)
  assert.equal(flow.interviewIds("a bakery").includes("ship_area"), false)
})

test("legacy questions keep the deployed prompts", () => {
  const expected = [
    ["client_name", "What is your full name?", true],
    ["personal_email", "What is your personal email?", true],
    ["business_email", "What is your business email?", false],
    ["business_name", "What is your business or product name?", true],
    ["personal_phone", "What is your personal cellphone number?", false],
    ["business_phone", "What is your business phone number?", false],
    ["business_address", "What is your business address?", false],
    ["business_website", "What is your business website?", true],
    ["facebook_url", "Please paste your Facebook page URL.", false],
    ["instagram_url", "If you have Instagram, paste the URL.", false],
    ["google_business_url", "If you have a Google Business Profile, paste the link.", false],
  ]
  assert.deepEqual(Array.from(questions.LEGACY_QUESTIONS, (item) => [item.field, item.question, item.required]), expected)
})

test("an empty legacy profile still walks 1 through 11 and then welcomes", async () => {
  const { db, state } = memory(active)
  const answers = ["Sam", "sam@example.com", "skip", "Flow Haus", "skip", "skip", "skip", "https://flow.example", "skip", "skip", "skip"]
  let step = 1
  for (let index = 0; index < answers.length; index += 1) {
    const res = await handle(db, { step, answer: answers[index] }, USER)
    assert.equal(res.status, 200)
    if (index < answers.length - 1) {
      assert.equal(res.body.done, false)
      assert.equal(res.body.step, index + 2)
      step = res.body.step
    } else {
      assert.equal(res.body.done, true)
      assert.equal(res.body.message, "Onboarding complete. Welcome to Studio.")
      assert.equal(res.body.playbook_open, true)
    }
  }
  assert.equal(state.values.client_name, "Sam")
  assert.equal(state.values.personal_email, "sam@example.com")
  assert.equal(state.values.business_name, "Flow Haus")
  assert.equal(state.values.business_website, "https://flow.example")
  assert.equal(state.values.business_email, undefined)
  assert.equal(state.values.growth_plan, undefined)
  assert.equal(state.complete, true)
  assert.ok(state.skipped.includes("business_email"))
  assert.equal(state.adjustments.length, 4)
  assert.ok(state.adjustments.every((row) => row.suggested_by === "seat_holder" && row.status === "applied"))
})

test("filled legacy fields are skipped and can still be changed", async () => {
  const { db, state } = memory(active, { client_name: "Sam" })
  const resume = await handle(db, { step: 1 }, USER)
  assert.equal(resume.body.field, "personal_email")
  assert.equal(resume.body.step, 2)
  const changed = await handle(db, { step: 1, answer: "Samantha" }, USER)
  assert.equal(state.values.client_name, "Samantha")
  assert.equal(changed.body.saved, true)
  assert.equal(state.adjustments[0].current_value.client_name, "Sam")
  assert.equal(state.adjustments[0].proposed_value.client_name, "Samantha")
})

test("required answers are enforced and a jump to the end does not finish an empty profile", async () => {
  const { db, state } = memory(active)
  const skipped = await handle(db, { step: 1, answer: "skip" }, USER)
  assert.equal(skipped.body.code, "required")
  assert.equal(skipped.body.done, false)
  assert.equal(skipped.body.step, 1)
  const email = await handle(db, { step: 2, answer: "not an email" }, USER)
  assert.equal(email.body.code, "invalid_email")
  assert.equal(state.complete, false)
  const jumped = await handle(db, { step: 12 }, USER)
  assert.equal(jumped.body.done, false)
  assert.equal(jumped.body.field, "client_name")
  assert.equal(state.complete, false)
})

test("a pending or non-beta seat is reported and does not get a write", async () => {
  const waiting = memory(pending)
  const blocked = await handle(waiting.db, { step: 1, answer: "Sam" }, USER)
  assert.equal(blocked.body.code, "seat_pending")
  assert.equal(blocked.body.saved, false)
  assert.match(blocked.body.message, /does not activate/)
  assert.equal(blocked.body.seat.is_beta, true)
  assert.equal(blocked.body.seat.source, "beta")
  assert.equal(blocked.body.seat.status, "pending")
  assert.equal(waiting.state.values.client_name, undefined)
  const look = await handle(waiting.db, { action: "status" }, USER)
  assert.equal(look.body.question_id, "name")
  assert.equal(look.body.seat.kind, "pending")

  const other = memory(paid)
  const denied = await handle(other.db, { action: "save", fields: { client_name: "Sam" } }, USER)
  assert.equal(denied.body.code, "seat_not_beta")
  assert.equal(other.state.values.client_name, undefined)
})

test("playbook saves one answer, branches, and does not invent a hidden answer", async () => {
  const { db, state } = memory(active)
  const early = await handle(db, { action: "answer", question_id: "service_area", answer: "Austin" }, USER)
  assert.equal(early.body.code, "not_applicable")
  assert.equal(state.values.service_area, undefined)

  await handle(db, { action: "answer", question_id: "name", answer: "I'd rather not say yet" }, USER)
  assert.equal(state.values.client_name, "I'd rather not say yet")
  await handle(db, { action: "answer", question_id: "business_name", answer: "Flow" }, USER)
  const niche = await handle(db, { action: "answer", question_id: "niche", answer: "online store" }, USER)
  assert.equal(niche.body.question_id, "ship_area")
  const booking = await handle(db, { action: "answer", question_id: "booking_hours", answer: "weekdays" }, USER)
  assert.equal(booking.body.code, "not_applicable")
  assert.equal(state.values.booking_hours, undefined)

  await handle(db, { action: "answer", question_id: "ship_area", answer: "United States" }, USER)
  assert.equal(state.values.service_area, "United States")
  assert.equal(state.values.business_address, undefined)
  await handle(db, { action: "answer", question_id: "offer", answer: "a mug for $18" }, USER)
  assert.equal(state.values.pricing, "$18")
  await handle(db, { action: "answer", question_id: "website", answer: "I don't have one" }, USER)
  assert.equal(state.values.business_website, "I don't have one")
  await handle(db, { action: "answer", question_id: "roadblock", answer: "I don't have one" }, USER)
  assert.equal(state.values.main_roadblock, growth.NO_ROADBLOCK_NOTE)
  await handle(db, { action: "answer", question_id: "socials", answer: "https://instagram.com/acme and https://facebook.com/acme." }, USER)
  assert.equal(state.values.instagram_url, "https://instagram.com/acme")
  assert.equal(state.values.facebook_url, "https://facebook.com/acme")
  await handle(db, { action: "answer", question_id: "email", answer: "use sam@example.com please" }, USER)
  assert.equal(state.values.personal_email, "sam@example.com")

  const skipped = await handle(db, { action: "answer", question_id: "tools", answer: "skip" }, USER)
  assert.equal(skipped.body.outcome, "skipped")
  assert.notEqual(skipped.body.question_id, "tools")
  const again = await handle(db, { action: "next" }, USER)
  assert.notEqual(again.body.question_id, "tools")
  assert.equal(state.values.current_tools, undefined)
})

test("a finished playbook writes the shared starter plan and a first action", async () => {
  const values = {
    client_name: "Sam",
    business_name: "Flow Haus",
    niche: "a bakery",
    service_area: "Austin",
    business_address: "Austin",
    offer: "cakes",
    pricing: "$20",
    target_customer: "neighbors",
    goals: "more calls",
    main_roadblock: "not enough people know about us",
    current_tools: "a notebook",
    business_website: "https://flow.example",
    social_profiles: "none",
    brand_colors: "warm",
    logo_note: "warm",
    booking_hours: "weekdays",
    lead_sources: "referrals",
    compliance_notes: "email only when they agree",
    personal_email: "sam@example.com",
    business_email: "hi@flow.example",
    personal_phone: "555",
    business_phone: "556",
  }
  const open = memory(active, { ...values, booking_hours: undefined })
  delete open.state.values.booking_hours
  const still = await handle(open.db, { action: "next" }, USER)
  assert.equal(still.body.question_id, "booking_hours")
  assert.equal(still.body.done, false)

  const { db, state } = memory(active, values)
  const done = await handle(db, { action: "next" }, USER)
  assert.equal(done.body.done, true)
  assert.equal(done.body.message, "Onboarding complete. Welcome to Studio.")
  assert.equal(done.body.next_action.id, "review_growth_plan")
  const plan = growth.starterGrowthPlan({
    business: "Flow Haus",
    customer: "neighbors",
    sources: "referrals",
    goal: "more calls",
    offer: "cakes",
    website: "https://flow.example",
    roadblock: "not enough people know about us",
  }).slice(0, 2000)
  assert.equal(state.values.growth_plan, plan)
  assert.equal(state.adjustments[0].note, "starter_growth_plan")
  assert.equal(state.complete, true)

  const noSite = memory(active, { ...values, business_website: "I don't have one" })
  const draft = await handle(noSite.db, { action: "finish" }, USER)
  assert.equal(draft.body.next_action.id, "draft_page")
})

test("suggestions stay pending until the seat holder applies them", async () => {
  const { db, state } = memory(active, { goals: "a few sales" })
  const created = await handle(db, {
    action: "suggest",
    fields: { goals: "more calls this month" },
    suggested_by: "ava",
    note: "shorter goal",
  }, USER)
  assert.equal(created.body.suggestion.suggested_by, "seat_holder")
  assert.equal(created.body.suggestion.status, "pending")
  assert.equal(state.values.goals, "a few sales")
  assert.equal(state.adjustments[0].suggested_by, "seat_holder")
  const id = created.body.suggestion.id

  const accepted = await handle(db, { action: "accept", suggestion_id: id }, USER)
  assert.equal(accepted.body.suggestion.status, "accepted")
  assert.equal(state.values.goals, "a few sales")

  const applied = await handle(db, { action: "apply", suggestion_id: id }, USER)
  assert.equal(applied.body.saved, true)
  assert.equal(state.values.goals, "more calls this month")
  assert.equal(state.adjustments[0].status, "applied")
  assert.equal(state.adjustments[0].current_value.goals, "a few sales")

  const listed = await handle(db, { action: "list", status: "applied" }, USER)
  assert.equal(listed.body.adjustments.length, 1)

  const second = await handle(db, { action: "suggest", fields: { niche: "a bakery" } }, USER)
  const declined = await handle(db, { action: "decline", suggestion_id: second.body.suggestion.id }, USER)
  assert.equal(declined.body.suggestion.status, "declined")
  const replay = await handle(db, { action: "apply", suggestion_id: second.body.suggestion.id }, USER)
  assert.equal(replay.status, 409)
  assert.equal(state.values.niche, undefined)
})

test("apply rechecks the suggestion so a decline wins without writing", async () => {
  const { db, state } = memory(active, { goals: "a few sales" })
  const created = await handle(db, { action: "suggest", fields: { goals: "more calls" } }, USER)
  const id = created.body.suggestion.id
  const original = db.applyAdjustment
  db.applyAdjustment = async (suggestionId) => {
    const row = state.adjustments.find((item) => item.id === suggestionId)
    if (row && row.status === "pending") row.status = "declined"
    return original(suggestionId)
  }
  const applied = await handle(db, { action: "apply", suggestion_id: id }, USER)
  assert.equal(applied.status, 409)
  assert.equal(state.values.goals, "a few sales")
  assert.equal(state.adjustments.find((row) => row.id === id).status, "declined")
})

test("every writable field can be saved or suggested in one request", async () => {
  const many = {}
  for (const field of flow.WRITABLE_FIELDS) many[field] = `value ${field}`
  const saved = memory(active)
  const save = await handle(saved.db, { action: "save", fields: many }, USER)
  assert.equal(save.status, 200)
  assert.equal(save.body.saved, true)
  assert.equal(save.body.history, undefined)
  assert.equal(saved.state.adjustments.length, 1)
  assert.equal(saved.state.adjustments[0].field_names.length, flow.WRITABLE_FIELDS.length)
  assert.equal(saved.state.values.client_name, "value client_name")

  const suggested = memory(active)
  const suggest = await handle(suggested.db, { action: "suggest", fields: many }, USER)
  assert.equal(suggest.status, 200)
  assert.equal(suggest.body.suggestion.field_names.length, flow.WRITABLE_FIELDS.length)
  assert.equal(suggested.state.values.client_name, undefined)
  assert.ok(flow.WRITABLE_FIELDS.length <= flow.MAX_ADJUSTMENT_FIELDS)
})

test("sensitive fields and other people's ids are refused", async () => {
  const { db, state } = memory(active, { client_name: "Sam" })
  const tax = await handle(db, { action: "save", fields: { client_name: "Pat", ein_tax_id: "12-3456789" } }, USER)
  assert.equal(tax.status, 400)
  assert.equal(tax.body.code, "sensitive_field")
  assert.equal(state.values.client_name, "Sam")
  const license = await handle(db, { action: "suggest", fields: { business_license_number: "99" } }, USER)
  assert.equal(license.body.code, "sensitive_field")
  assert.equal(state.adjustments.length, 0)
  const blank = await handle(db, { action: "save", fields: { client_name: "   " } }, USER)
  assert.equal(blank.body.code, "empty_value")
  const other = await handle(db, { step: 1, user_id: "someone-else" }, USER)
  assert.equal(other.status, 403)
  const unknown = await handle(db, { action: "erase" }, USER)
  assert.equal(unknown.status, 400)
})

test("direct edits apply immediately and text is clipped like the studio form", async () => {
  const { db, state } = memory(active)
  const saved = await handle(db, { action: "save", field: "personal_phone", value: "555-0100", note: "seat holder" }, USER)
  assert.equal(saved.body.saved, true)
  assert.equal(state.values.personal_phone, "555-0100")
  assert.equal(state.adjustments[0].status, "applied")
  assert.equal(state.adjustments[0].note, "seat holder")
  const long = "a".repeat(2500)
  assert.equal(flow.clip(long), fields.onboardingPatch({ client_name: long }).client_name)
  assert.equal(flow.WRITABLE_FIELDS.includes("ein_tax_id"), false)
  assert.equal(flow.SKIPPABLE_FIELDS.includes("client_name"), false)
  assert.equal(flow.SKIPPABLE_FIELDS.includes("business_website"), false)
})

test("the migration and function stay on the caller jwt", () => {
  const sql = fs.readFileSync("supabase/migrations/20261201_beta_onboarding_interview.sql", "utf8")
  const source = fs.readFileSync("supabase/functions/beta-onboarding/index.ts", "utf8")
  const config = fs.readFileSync("supabase/config.toml", "utf8")
  function quoted(startMarker, endMarker) {
    const start = sql.indexOf(startMarker)
    const end = sql.indexOf(endMarker, start + startMarker.length)
    assert.ok(start >= 0 && end > start)
    return [...sql.slice(start, end).matchAll(/'([a-z0-9_]+)'/g)].map((match) => match[1])
  }
  assert.deepEqual(quoted("writable_fields:", "banned_fields:"), [...flow.WRITABLE_FIELDS])
  assert.deepEqual(quoted("skippable_fields:", "end_skippable_fields"), [...flow.SKIPPABLE_FIELDS])
  assert.deepEqual(quoted("banned_fields:", "begin"), ["ein_tax_id", "business_license_number"])
  assert.match(sql, /cardinality\(field_names\) between 1 and 40/)
  assert.match(sql, /apply_onboarding_adjustment/)
  assert.equal(/between 1 and 12/.test(sql), false)
  assert.match(sql, /enable row level security/i)
  assert.match(sql, /with check \(\(select auth\.uid\(\)\) = user_id\)/)
  assert.match(sql, /suggested_by = 'seat_holder'/)
  assert.match(sql, /revoke all on function public\.beta_seat_for_caller\(\) from public, anon/)
  assert.match(sql, /grant execute on function public\.beta_seat_for_caller\(\) to authenticated/)
  assert.equal(/grant execute on function public\.beta_seat_for_caller\(\) to anon/i.test(sql), false)
  assert.match(sql, /function public\.beta_seat_for_caller\(\)[\s\S]*security definer/)
  assert.match(sql, /function public\.onboarding_adjustments_guard\(\)[\s\S]*security invoker/)
  assert.equal(/grant [^;]*onboarding_adjustments to anon/i.test(sql), false)
  assert.match(config, /\[functions\.beta-onboarding\]\nverify_jwt = true/)
  assert.match(source, /SUPABASE_ANON_KEY/)
  assert.match(source, /getUser\(token\)/)
  assert.equal(/SERVICE_ROLE|service_role/.test(source), false)
  assert.equal(source.includes("suggested_by: \"seat_holder\""), true)
})
