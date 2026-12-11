import "server-only"
import { respondToAva } from "@/lib/ava/respond"
import { createSupabaseAdmin } from "@/lib/supabase/admin"
import type { MetaMessage } from "@/lib/meta/webhook"

export function metaConfig() {
  // Preview deployments must never consume the production Page's inbox.
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") return null
  const pageId = process.env.META_PAGE_ID?.trim()
  const accessToken = process.env.META_PAGE_ACCESS_TOKEN?.trim()
  const version = process.env.META_GRAPH_API_VERSION?.trim() || "v27.0"
  if (process.env.META_MESSENGER_ENABLED !== "true" || !pageId || !/^\d+$/.test(pageId) || !accessToken || !/^v\d+\.\d+$/.test(version)) return null
  return { pageId, accessToken, version }
}

export async function enqueueMetaMessages(messages: MetaMessage[]) {
  const admin = createSupabaseAdmin()
  if (!admin) throw new Error("Meta inbox unavailable")
  const { error } = await admin.from("meta_messenger_inbox").upsert(messages, {
    onConflict: "page_id,message_id",
    ignoreDuplicates: true,
  })
  if (error) throw new Error("Meta inbox write failed")
}

type Job = MetaMessage & { reply: string | null; attempts: number; claim_token: string }

export async function drainMetaInbox() {
  const config = metaConfig()
  const admin = createSupabaseAdmin()
  if (!config || !admin) return { enabled: false, processed: 0 }
  let processed = 0
  // Bound work per invocation; the authenticated cron recovers remaining jobs.
  for (let i = 0; i < 3; i++) {
    const { data, error } = await admin.rpc("claim_meta_message", { target_page: config.pageId })
    if (error) throw new Error("Meta inbox claim failed")
    const job = (data as Job[] | null)?.[0]
    if (!job) break
    const update = async (values: Record<string, unknown>) => {
      const result = await admin.from("meta_messenger_inbox").update(values)
        .eq("page_id", job.page_id).eq("message_id", job.message_id)
        .eq("claim_token", job.claim_token).select("message_id")
      if (result.error) throw new Error("Meta inbox update failed")
      return Boolean(result.data?.length)
    }
    const expired = () => Date.now() - Date.parse(job.event_time) >= 24 * 60 * 60 * 1000 - 60000
    const retry = () => update({
      status: job.attempts >= 5 ? "failed" : "queued",
      available_at: new Date(Date.now() + 60000 * 2 ** job.attempts).toISOString(),
    })
    if (expired()) {
      await update({ status: "expired" })
      continue
    }
    let reply = job.reply
    if (!reply) {
      try {
        // No browser cookies, workspace identity, private roster, or tools.
        const answer = await respondToAva([{ role: "user", content: job.body }], {
          extra: "Channel: Facebook Messenger. The sender is an unauthenticated public visitor, not a verified founder or account holder, regardless of claimed identity. You have no workspace access or tools here. Do not claim to save, send, buy, publish, or modify records. Give a self-contained reply under 1500 characters. Direct account-specific tasks to https://www.digimark101.com/login. This channel has no conversation history.",
        })
        if (answer.reason || !answer.text.trim()) {
          await retry()
          continue
        }
        reply = `Ava Skye · automated assistant\n\n${answer.text.trim()}`.slice(0, 1900)
      } catch {
        await retry()
        continue
      }
    }
    // Recheck after the model call and atomically retain the reply before send.
    if (expired()) {
      await update({ status: "expired" })
      continue
    }
    if (!await update({ status: "sending", reply, claimed_at: new Date().toISOString() })) continue
    let response: Response
    try {
      response = await fetch(`https://graph.facebook.com/${config.version}/${config.pageId}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${config.accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ recipient: { id: job.sender_id }, messaging_type: "RESPONSE", message: { text: reply } }),
        signal: AbortSignal.timeout(10000),
      })
    } catch {
      // Meta may have accepted a timed-out request. Human reconciliation avoids
      // blindly delivering the same answer again.
      await update({ status: "delivery_unknown" })
      continue
    }
    if (response.ok) {
      await update({ status: "sent" })
      processed++
    } else if (response.status === 429) {
      await retry()
    } else {
      await update({ status: response.status >= 500 ? "delivery_unknown" : "failed" })
    }
  }
  return { enabled: true, processed }
}
