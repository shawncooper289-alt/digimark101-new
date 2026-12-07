import { isOwnerIdentity } from "@/lib/owner/access"
import { currentUser } from "@/lib/supabase/server"
import { clientIp, sameOrigin, tooManyRequests } from "@/lib/http"
import { ownerPlayStatus, startOwnerPlay } from "@/lib/temporal/client"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  const { user } = await currentUser()
  if (!user?.id || !isOwnerIdentity(user)) return Response.json({ error: "Owner access required." }, { status: 403 })
  if (!sameOrigin(request)) return Response.json({ error: "Cross-origin request blocked." }, { status: 403 })
  if (process.env.VERCEL_ENV !== "production") return Response.json({ error: "Production workflows are disabled on previews." }, { status: 503 })
  if (await tooManyRequests(`owner-workflow:${user.id}:${clientIp(request)}`, 3)) return Response.json({ error: "Try again in a minute." }, { status: 429 })
  const body: unknown = await request.json().catch(() => null)
  const input = body && typeof body === "object" ? body as Record<string, unknown> : {}
  const brief = typeof input.brief === "string" ? input.brief.trim() : ""
  const requestId = typeof input.requestId === "string" ? input.requestId : ""
  if (!brief || brief.length > 4000 || !/^[a-zA-Z0-9_-]{8,100}$/.test(requestId)) return Response.json({ error: "Supply a brief and a stable requestId (8–100 letters, numbers, underscores or hyphens)." }, { status: 400 })
  try {
    return Response.json({ ...await startOwnerPlay(user.id, requestId, brief), draftOnly: true }, { status: 202 })
  } catch {
    return Response.json({ error: "Workflow service unavailable. Normal Ava chat is unchanged; no completion is claimed. Retry with the same requestId to avoid duplicates." }, { status: 503 })
  }
}

export async function GET(request: Request) {
  const { user } = await currentUser()
  if (!user?.id || !isOwnerIdentity(user)) return Response.json({ error: "Owner access required." }, { status: 403 })
  const id = new URL(request.url).searchParams.get("id") || ""
  if (!id.startsWith(`owner-${user.id}-`) || id.length > 150) return Response.json({ error: "Invalid workflow id." }, { status: 400 })
  try { return Response.json(await ownerPlayStatus(user.id, id)) }
  catch { return Response.json({ error: "Workflow status unavailable." }, { status: 503 }) }
}
