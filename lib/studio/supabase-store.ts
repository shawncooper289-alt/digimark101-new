import type { SupabaseClient } from "@supabase/supabase-js"
import { RecordFailure, type RecordDeskSpec, type Row, type Store } from "@/lib/studio/records"

function mapError(error: { message?: string; code?: string }) {
  const message = error.message ?? ""
  if (error.code === "42P01" || error.code === "PGRST205" || /schema cache|could not find the table|does not exist/i.test(message)) {
    return new RecordFailure("Apply supabase/migrations/20261202_studio_desks.sql before using this desk. Nothing was invented.", 503)
  }
  return new RecordFailure("Could not update this workspace.", 502)
}

export function supabaseStore(client: SupabaseClient): Store {
  return {
    async list(spec: RecordDeskSpec, ownerId: string) {
      let query = client.from(spec.table).select(spec.select).eq("owner_id", ownerId).order("created_at", { ascending: false }).limit(50)
      if (spec.filter) query = query.eq(spec.filter.column, spec.filter.value)
      const { data, error } = await query
      if (error) throw mapError(error)
      return (data ?? []) as unknown as Row[]
    },
    async insert(table, row, select) {
      const { data, error } = await client.from(table).insert(row).select(select).single()
      if (error) throw mapError(error)
      return (data ?? {}) as unknown as Row
    },
    async update(table, id, ownerId, patch, select) {
      const { data, error } = await client.from(table).update(patch).eq("id", id).eq("owner_id", ownerId).select(select).maybeSingle()
      if (error) throw mapError(error)
      return (data ?? null) as unknown as Row | null
    },
    async remove(table, id, ownerId) {
      const { error } = await client.from(table).delete().eq("id", id).eq("owner_id", ownerId)
      if (error) throw mapError(error)
    },
    async listOutbox(ownerId, desk) {
      let query = client.from("studio_outbox").select("id,desk,action,record_id,summary,status,created_at").eq("owner_id", ownerId).order("created_at", { ascending: false }).limit(40)
      if (desk) query = query.eq("desk", desk)
      const { data, error } = await query
      if (error) throw mapError(error)
      return (data ?? []) as unknown as Row[]
    },
    async insertOutbox(row) {
      const { data, error } = await client.from("studio_outbox").insert(row).select("id,desk,action,record_id,summary,status").single()
      if (error) throw mapError(error)
      return (data ?? {}) as unknown as Row
    },
    async updateOutbox(id, ownerId, patch) {
      const { data, error } = await client.from("studio_outbox").update(patch).eq("id", id).eq("owner_id", ownerId).select("id,desk,action,record_id,summary,status").maybeSingle()
      if (error) throw mapError(error)
      return (data ?? null) as unknown as Row | null
    },
    async count(table, ownerId) {
      const { count, error } = await client.from(table).select("id", { count: "exact", head: true }).eq("owner_id", ownerId)
      if (error) return null
      return count ?? 0
    },
  }
}
