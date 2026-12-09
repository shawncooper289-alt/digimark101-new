import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"
import { STUDIO_APPS } from "@/lib/studio/apps"
import {
  approveOutbox,
  createRecord,
  deleteRecord,
  listRecords,
  queueRecord,
  RecordFailure,
  updateRecord,
  type Row,
} from "@/lib/studio/records"
import { supabaseStore } from "@/lib/studio/supabase-store"
import type { ToolRow } from "@/lib/ava/tools/effects"

function argsOf(args: Record<string, unknown>): Row {
  const next: Row = {}
  for (const [key, value] of Object.entries(args)) {
    if (typeof value === "string" || typeof value === "number") next[key] = value
  }
  return next
}

export async function runStudioTool(supabase: SupabaseClient, name: string, ownerId: string, args: Record<string, unknown>): Promise<{ summary: string; rows: ToolRow[] }> {
  if (name === "studio.apps") {
    const rows = STUDIO_APPS.map((app) => ({
      id: app.id,
      title: app.name,
      meta: `${app.route}. ${app.description}`,
    }))
    return { rows, summary: rows.map((row) => `${row.title} (${row.meta})`).join(" ") }
  }
  const store = supabaseStore(supabase)
  const fields = argsOf(args)
  const desk = typeof args.desk === "string" ? args.desk : ""
  try {
    if (name === "records.list") return listRecords(store, ownerId, desk)
    if (name === "records.create") return createRecord(store, ownerId, desk, fields)
    if (name === "records.update") return updateRecord(store, ownerId, desk, fields)
    if (name === "records.delete") return deleteRecord(store, ownerId, desk, fields)
    if (name === "records.queue") return queueRecord(store, ownerId, desk, fields, process.env)
    if (name === "records.approve") return approveOutbox(store, ownerId, fields, process.env)
  } catch (error) {
    if (error instanceof RecordFailure) throw error
    throw error
  }
  throw new RecordFailure("That desk action is not available.")
}
