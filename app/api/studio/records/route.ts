import { NextResponse } from "next/server"
import { deskOwnerId, seatAllows, seatFor, type StudioSeat } from "@/lib/studio/access"
import {
  approveOutbox,
  connectorForDesk,
  countWorkspace,
  createRecord,
  deleteRecord,
  deskSpec,
  listOutboxRows,
  listRecords,
  queueRecord,
  RecordFailure,
  updateRecord,
  type Row,
} from "@/lib/studio/records"
import { supabaseStore } from "@/lib/studio/supabase-store"
import { clientIp, sameOrigin, tooManyRequests } from "@/lib/http"
import { isOwnerIdentity } from "@/lib/owner/access"
import { createSupabaseAdmin } from "@/lib/supabase/admin"
import { currentUser } from "@/lib/supabase/server"

export const dynamic = "force-dynamic"

function denied(seat: StudioSeat, min: "member" | "admin" | "owner") {
  return !seatAllows(seat, min)
}

function workspaceClient(supabase: NonNullable<Awaited<ReturnType<typeof currentUser>>["supabase"]>, userId: string, founder: boolean, requested: string) {
  const ownerId = deskOwnerId({ userId, founder, requested })
  if (ownerId === userId) return { client: supabase, ownerId }
  const admin = createSupabaseAdmin()
  if (!admin) return { error: "Switching workspaces needs the server key. Nothing was changed." as const }
  return { client: admin, ownerId }
}

export async function GET(request: Request) {
  if (await tooManyRequests(`records:${clientIp(request)}`, 60)) {
    return NextResponse.json({ ok: false, summary: "Too many requests. Wait a minute and try again.", rows: [] }, { status: 429 })
  }
  const url = new URL(request.url)
  const desk = url.searchParams.get("desk") || ""
  const { supabase, user } = await currentUser()
  if (!supabase || !user) {
    return NextResponse.json({
      ok: false,
      summary: "Sign in to load this workspace.",
      rows: [],
      connector: connectorForDesk(desk, process.env),
    }, { status: 401 })
  }
  const founder = isOwnerIdentity(user)
  const scoped = workspaceClient(supabase, user.id, founder, url.searchParams.get("workspace") || "")
  if ("error" in scoped) return NextResponse.json({ ok: false, summary: scoped.error, rows: [] }, { status: 503 })
  const store = supabaseStore(scoped.client)
  try {
    if (desk === "counts") {
      const result = await countWorkspace(store, scoped.ownerId)
      return NextResponse.json({ ok: true, ...result, outbox: [], connector: null })
    }
    const spec = deskSpec(desk)
    if (!spec) return NextResponse.json({ ok: false, summary: "That desk is not available.", rows: [] }, { status: 404 })
    const [listed, outbox] = await Promise.all([listRecords(store, scoped.ownerId, desk), listOutboxRows(store, scoped.ownerId, desk)])
    return NextResponse.json({
      ok: true,
      ...listed,
      outbox,
      connector: connectorForDesk(desk, process.env),
      fields: spec.columns,
      lede: spec.lede,
      title: spec.title,
      canQueue: Boolean(spec.queue),
    })
  } catch (error) {
    const message = error instanceof RecordFailure ? error.message : "Could not load this desk."
    const status = error instanceof RecordFailure ? error.status : 502
    return NextResponse.json({ ok: false, summary: message, rows: [] }, { status })
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ ok: false, summary: "Cross-origin request blocked.", rows: [] }, { status: 403 })
  if (await tooManyRequests(`records-post:${clientIp(request)}`, 40)) {
    return NextResponse.json({ ok: false, summary: "Too many requests. Wait a minute and try again.", rows: [] }, { status: 429 })
  }
  const { supabase, user } = await currentUser()
  if (!supabase || !user) return NextResponse.json({ ok: false, summary: "Sign in to save to your workspace.", rows: [] }, { status: 401 })
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, summary: "A valid JSON request is required.", rows: [] }, { status: 400 })
  }
  const record = body && typeof body === "object" ? (body as { action?: unknown; desk?: unknown; confirmed?: unknown; values?: unknown; workspaceId?: unknown }) : {}
  const action = typeof record.action === "string" ? record.action : ""
  const desk = typeof record.desk === "string" ? record.desk : ""
  const values = record.values && typeof record.values === "object" ? (record.values as Row) : {}
  const founder = isOwnerIdentity(user)
  const scoped = workspaceClient(supabase, user.id, founder, typeof record.workspaceId === "string" ? record.workspaceId : "")
  if ("error" in scoped) return NextResponse.json({ ok: false, summary: scoped.error, rows: [] }, { status: 503 })
  const { data } = await supabase.from("workspace_members").select("role").eq("user_id", user.id)
  const roles = Array.isArray(data) ? data.map((row) => String((row as { role?: string }).role ?? "")) : []
  const seat = seatFor({ founder, signedIn: true, roles })
  const min = action === "approve" ? "owner" : action === "delete" || action === "queue" ? "admin" : "member"
  if (denied(seat, min)) {
    return NextResponse.json({ ok: false, summary: "Your role cannot do that.", rows: [] }, { status: 403 })
  }
  if ((action === "delete" || action === "queue" || action === "approve") && record.confirmed !== true) {
    return NextResponse.json({
      ok: true,
      pending: true,
      summary: "Confirm to keep this in the workspace. It is not delivered, published, charged, or dialed.",
      rows: [],
    })
  }
  const store = supabaseStore(scoped.client)
  try {
    const result =
      action === "create"
        ? await createRecord(store, scoped.ownerId, desk, values)
        : action === "update"
          ? await updateRecord(store, scoped.ownerId, desk, values)
          : action === "delete"
            ? await deleteRecord(store, scoped.ownerId, desk, values)
            : action === "queue"
              ? await queueRecord(store, scoped.ownerId, desk, values, process.env)
              : action === "approve"
                ? await approveOutbox(store, scoped.ownerId, values, process.env)
                : null
    if (!result) return NextResponse.json({ ok: false, summary: "That action is not available.", rows: [] }, { status: 400 })
    return NextResponse.json({ ok: true, ...result })
  } catch (error) {
    const message = error instanceof RecordFailure ? error.message : "Could not update this workspace."
    const status = error instanceof RecordFailure ? error.status : 502
    return NextResponse.json({ ok: false, summary: message, rows: [] }, { status })
  }
}
