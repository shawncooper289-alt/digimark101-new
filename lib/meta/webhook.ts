import { createHmac, timingSafeEqual } from "node:crypto"

export function matchesToken(actual: string, expected: string) {
  if (!actual || !expected) return false
  const a = Buffer.from(actual)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export function validMetaSignature(body: Uint8Array, signature: string | null, secret: string) {
  const match = /^sha256=([a-f0-9]{64})$/i.exec(signature || "")
  if (!secret || !match) return false
  return timingSafeEqual(createHmac("sha256", secret).update(body).digest(), Buffer.from(match[1], "hex"))
}

export type MetaMessage = {
  page_id: string
  message_id: string
  sender_id: string
  body: string
  event_time: string
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

// Only incoming text messages for the configured Page. Never handle echoes,
// receipts, standby events, other Pages, or identities as application users.
export function incomingMetaMessages(payload: unknown, pageId: string, now = Date.now()): MetaMessage[] {
  const root = record(payload)
  if (root.object !== "page" || !Array.isArray(root.entry)) return []
  const messages = new Map<string, MetaMessage>()
  for (const item of root.entry) {
    const entry = record(item)
    if (entry.id !== pageId || !Array.isArray(entry.messaging)) continue
    for (const value of entry.messaging) {
      const event = record(value)
      const message = record(event.message)
      const sender = record(event.sender).id
      if (record(event.recipient).id !== pageId || sender === pageId || typeof sender !== "string" || !/^\d+$/.test(sender)) continue
      if (message.is_echo || message.is_deleted || message.is_unsupported) continue
      if (typeof message.mid !== "string" || !message.mid || message.mid.length > 512) continue
      if (typeof message.text !== "string" || !message.text.trim()) continue
      const time = event.timestamp
      if (typeof time !== "number" || !Number.isFinite(time) || time > now + 60000 || time < now - 24 * 60 * 60 * 1000) continue
      messages.set(message.mid, {
        page_id: pageId,
        message_id: message.mid,
        sender_id: sender,
        body: message.text.trim().slice(0, 4000),
        event_time: new Date(time).toISOString(),
      })
    }
  }
  return [...messages.values()]
}
