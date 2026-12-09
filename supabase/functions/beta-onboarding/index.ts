// Beta onboarding for a signed-in seat holder.
// Uses the caller's JWT and the anon key so RLS applies. Do not use the service role here.
// Deploy only after Shawn reviews: supabase functions deploy beta-onboarding

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.118.0"
import {
  handleBetaOnboarding,
  parseSeat,
  WRITABLE_FIELDS,
  type AdjustmentRow,
  type AdjustmentStatus,
  type BetaDb,
  type NewAdjustment,
  type ProfilePatch,
} from "./flow.ts"

type DbError = { message?: string; code?: string } | null

function classify(error: DbError) {
  if (!error) return null
  const text = `${error.message ?? ""} ${error.code ?? ""}`
  if (/beta_seat_for_caller|PGRST202|42883/i.test(text)) return { message: "seat_unavailable" }
  if (/skipped_fields|onboarding_adjustments|PGRST204|PGRST205|42P01|42703/i.test(text)) return { message: "migration_required" }
  if (/applied is final|declined is final|only status|PGRST116/i.test(text)) return { message: "conflict" }
  return { message: "save_failed" }
}

function asRecord(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function asAdjustment(row: Record<string, unknown> | null): AdjustmentRow | null {
  if (!row || typeof row.id !== "string") return null
  return {
    id: row.id,
    user_id: typeof row.user_id === "string" ? row.user_id : undefined,
    suggested_by: typeof row.suggested_by === "string" ? row.suggested_by : "seat_holder",
    field_names: Array.isArray(row.field_names) ? row.field_names.filter((item): item is string => typeof item === "string") : [],
    current_value: asRecord(row.current_value),
    proposed_value: asRecord(row.proposed_value),
    note: typeof row.note === "string" ? row.note : null,
    status: typeof row.status === "string" ? row.status : "pending",
    created_at: typeof row.created_at === "string" ? row.created_at : "",
    updated_at: typeof row.updated_at === "string" ? row.updated_at : "",
    resolved_at: typeof row.resolved_at === "string" ? row.resolved_at : null,
  }
}

const ADJUSTMENT_COLUMNS = "id, user_id, suggested_by, field_names, current_value, proposed_value, note, status, created_at, updated_at, resolved_at"

function database(supabase: ReturnType<typeof createClient>, userId: string): BetaDb {
  return {
    async seat() {
      const { data, error } = await supabase.rpc("beta_seat_for_caller")
      if (error) return { data: null, error: classify(error) }
      const parsed = parseSeat(data)
      if (!parsed) return { data: null, error: { message: "seat_unavailable" } }
      return { data: parsed, error: null }
    },
    async profile() {
      const full = [...WRITABLE_FIELDS, "onboarding_complete", "skipped_fields"].join(",")
      const first = await supabase.from("client_onboarding").select(full).eq("user_id", userId).maybeSingle()
      if (!first.error) return { data: (first.data ?? null) as Record<string, unknown> | null, error: null }
      const text = `${first.error.message ?? ""} ${first.error.code ?? ""}`
      if (!/skipped_fields|main_roadblock|growth_plan|PGRST204|42703/i.test(text)) {
        return { data: null, error: { message: "save_failed" } }
      }
      const shorter = [...WRITABLE_FIELDS.filter((field) => field !== "main_roadblock" && field !== "growth_plan"), "onboarding_complete"].join(",")
      const second = await supabase.from("client_onboarding").select(shorter).eq("user_id", userId).maybeSingle()
      if (second.error) return { data: null, error: classify(second.error) }
      return { data: (second.data ?? null) as Record<string, unknown> | null, error: null }
    },
    async saveProfile(patch: ProfilePatch) {
      const row: Record<string, unknown> = { user_id: userId, updated_at: new Date().toISOString() }
      if (patch.values) Object.assign(row, patch.values)
      if (patch.skipped) row.skipped_fields = patch.skipped
      if (patch.complete) row.onboarding_complete = true
      const { error } = await supabase.from("client_onboarding").upsert(row, { onConflict: "user_id" })
      return { error: classify(error) }
    },
    async addAdjustment(input: NewAdjustment) {
      const { data, error } = await supabase
        .from("onboarding_adjustments")
        .insert({
          user_id: userId,
          suggested_by: "seat_holder",
          field_names: input.field_names,
          current_value: input.current_value,
          proposed_value: input.proposed_value,
          note: input.note,
          status: input.status,
        })
        .select("id")
        .single()
      if (error || !data?.id) return { data: null, error: classify(error) ?? { message: "save_failed" } }
      return { data: { id: String(data.id) }, error: null }
    },
    async listAdjustments(status?: AdjustmentStatus) {
      let query = supabase
        .from("onboarding_adjustments")
        .select(ADJUSTMENT_COLUMNS)
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(50)
      if (status) query = query.eq("status", status)
      const { data, error } = await query
      if (error) return { data: [], error: classify(error) }
      const rows = (data ?? []).map((row) => asAdjustment(row as Record<string, unknown>)).filter((row): row is AdjustmentRow => Boolean(row))
      return { data: rows, error: null }
    },
    async getAdjustment(id: string) {
      const { data, error } = await supabase
        .from("onboarding_adjustments")
        .select(ADJUSTMENT_COLUMNS)
        .eq("id", id)
        .eq("user_id", userId)
        .maybeSingle()
      if (error) return { data: null, error: classify(error) }
      return { data: asAdjustment((data ?? null) as Record<string, unknown> | null), error: null }
    },
    async setAdjustmentStatus(id: string, status: AdjustmentStatus) {
      const { data, error } = await supabase
        .from("onboarding_adjustments")
        .update({ status })
        .eq("id", id)
        .eq("user_id", userId)
        .select(ADJUSTMENT_COLUMNS)
        .single()
      if (error) return { data: null, error: classify(error) }
      return { data: asAdjustment(data as Record<string, unknown>), error: null }
    },
    async applyAdjustment(id: string) {
      const { data, error } = await supabase.rpc("apply_onboarding_adjustment", { adjustment_id: id })
      if (error) return { data: null, error: classify(error) }
      const body = data && typeof data === "object" ? data as Record<string, unknown> : null
      if (!body || body.ok !== true) {
        return { data: null, error: { message: body?.code === "not_found" ? "not_found" : "conflict" } }
      }
      return { data: { unchanged: body.code === "unchanged" }, error: null }
    },
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return Response.json({ error: "Send a POST request.", code: "method" }, { status: 405 })
  const header = req.headers.get("Authorization") || ""
  const token = /^Bearer\s+(\S+)/i.exec(header)?.[1]
  if (!token) return Response.json({ error: "Unauthorized" }, { status: 401 })

  const url = Deno.env.get("SUPABASE_URL")
  const anon = Deno.env.get("SUPABASE_ANON_KEY")
  if (!url || !anon) return Response.json({ error: "Sign-in is not configured." }, { status: 503 })

  const supabase = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data.user) return Response.json({ error: "Invalid user" }, { status: 401 })

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: "Send a JSON object.", code: "invalid_shape" }, { status: 400 })
  }

  const result = await handleBetaOnboarding(database(supabase, data.user.id), body, data.user.id)
  return Response.json(result.body, { status: result.status })
})
