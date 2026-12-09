"use client"

import { useRef, useState } from "react"

type Job = { workflowId?: string; status?: string; error?: string; result?: { assignments?: { specialistId: string; result: string }[] } }

export function DurableDraft() {
  const [brief, setBrief] = useState("")
  const [job, setJob] = useState<Job | null>(null)
  const [busy, setBusy] = useState(false)
  const requestId = useRef("")

  async function submit(check = false) {
    setBusy(true)
    try {
      if (!requestId.current) requestId.current = crypto.randomUUID()
      const response = await fetch(check && job?.workflowId ? `/api/office/workflows?id=${encodeURIComponent(job.workflowId)}` : "/api/office/workflows", check ? {} : {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief, requestId: requestId.current }),
      })
      const next = await response.json() as Job
      setJob(previous => ({ ...previous, ...next, error: response.ok ? undefined : next.error || "Workflow unavailable." }))
    } catch {
      setJob(previous => ({ ...previous, error: "Could not reach the workflow service. Retry the same brief to keep the same request ID." }))
    } finally { setBusy(false) }
  }

  return <section className="rounded-[1.4rem] border border-ink/10 bg-card p-5" aria-labelledby="durable-draft">
    <h2 id="durable-draft" className="font-serif text-2xl">Durable draft · Temporal</h2>
    <p className="mt-2 text-sm text-ink-soft">Optional owner-only background drafting with retries. Normal Ava chat stays separate. This uses model credits, does not send or publish anything, and is not a database backup. Production only.</p>
    <form className="mt-4 grid gap-3" onSubmit={event => { event.preventDefault(); void submit() }}>
      <label htmlFor="durable-brief" className="grid gap-1 text-sm">Brief
        <textarea id="durable-brief" maxLength={4000} required disabled={busy || Boolean(job?.workflowId)} value={brief} onChange={event => { setBrief(event.target.value); requestId.current = ""; setJob(null) }} className="min-h-24 rounded-xl border border-ink/15 bg-paper px-3 py-2" />
      </label>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-signal" type="submit" disabled={busy || !brief.trim() || Boolean(job?.workflowId)}>{busy ? "Working…" : "Start draft"}</button>
        {job?.workflowId ? <button className="btn btn-ghost" type="button" disabled={busy} onClick={() => void submit(true)}>Check progress</button> : null}
        <button className="btn btn-ghost" type="button" disabled={busy} onClick={() => { setBrief(""); setJob(null); requestId.current = "" }}>New brief</button>
      </div>
    </form>
    {job?.error ? <p className="mt-3 text-sm" role="alert">{job.error}</p> : null}
    {job?.status ? <p className="mt-3 text-sm" role="status">Workflow: {job.status}</p> : null}
    {job?.result?.assignments?.map(item => <article key={item.specialistId} className="mt-4"><h3 className="font-medium">{item.specialistId} draft</h3><p className="mt-2 whitespace-pre-wrap text-sm">{item.result}</p></article>)}
  </section>
}
