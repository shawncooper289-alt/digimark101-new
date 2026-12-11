import { after } from "next/server"
import { drainMetaInbox, enqueueMetaMessages, metaConfig } from "@/lib/meta/inbox"
import { incomingMetaMessages, matchesToken, validMetaSignature } from "@/lib/meta/webhook"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 180

export async function GET(request: Request) {
  const expected = process.env.META_VERIFY_TOKEN?.trim() || ""
  if (!expected) return new Response("Webhook not configured", { status: 503 })
  const query = new URL(request.url).searchParams
  if (query.get("hub.mode") !== "subscribe" || !matchesToken(query.get("hub.verify_token") || "", expected) || !query.get("hub.challenge")) {
    return new Response("Forbidden", { status: 403 })
  }
  return new Response(query.get("hub.challenge"), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  })
}

export async function POST(request: Request) {
  const secret = process.env.META_APP_SECRET?.trim()
  if (!secret) return new Response("Webhook not configured", { status: 503 })
  // Bound the raw stream before parsing, even when Content-Length is absent.
  const reader = request.body?.getReader()
  if (!reader) return new Response("Missing body", { status: 400 })
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > 1024 * 1024) {
        await reader.cancel()
        return new Response("Payload too large", { status: 413 })
      }
      chunks.push(value)
    }
  } catch {
    return new Response("Invalid body", { status: 400 })
  }
  const raw = Buffer.concat(chunks)
  if (!validMetaSignature(raw, request.headers.get("x-hub-signature-256"), secret)) {
    return new Response("Invalid signature", { status: 401 })
  }
  let payload: unknown
  try {
    payload = JSON.parse(raw.toString("utf8"))
  } catch {
    return new Response("Invalid JSON", { status: 400 })
  }
  const config = metaConfig()
  if (!config) return new Response("Messenger not configured", { status: 503 })
  const messages = incomingMetaMessages(payload, config.pageId)
  if (messages.length) {
    try {
      await enqueueMetaMessages(messages)
    } catch {
      // A non-2xx lets Meta retry; never acknowledge a lost inbox write.
      console.error("Meta inbox unavailable")
      return new Response("Inbox unavailable", { status: 503 })
    }
    after(async () => {
      try { await drainMetaInbox() } catch { console.error("Meta inbox processing failed") }
    })
  }
  return new Response("EVENT_RECEIVED")
}
