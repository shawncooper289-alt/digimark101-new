import { drainMetaInbox } from "@/lib/meta/inbox"
import { matchesToken } from "@/lib/meta/webhook"

export const runtime = "nodejs"
export const maxDuration = 180

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim()
  if (!secret || !matchesToken(request.headers.get("authorization") || "", `Bearer ${secret}`)) {
    return Response.json({ error: "unauthorized" }, { status: 401 })
  }
  try {
    return Response.json(await drainMetaInbox())
  } catch {
    console.error("Meta inbox processing failed")
    return Response.json({ error: "Inbox unavailable" }, { status: 503 })
  }
}
