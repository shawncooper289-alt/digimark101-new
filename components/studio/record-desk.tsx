"use client"

import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import { usePlatform } from "@/components/studio/platform-provider"
import { deskSpec, type Column } from "@/lib/studio/records"

type Listed = { id: string; title: string; meta: string; status?: string; values?: Record<string, string> }
type Connector = { label: string; connected: boolean; missing: string[]; note: string }

export function RecordDesk({ desk, embedded = false }: { desk: string; embedded?: boolean }) {
  const platform = usePlatform()
  const workspaceId = platform.workspaceId ?? ""
  const spec = deskSpec(desk)
  const [rows, setRows] = useState<Listed[]>([])
  const [outbox, setOutbox] = useState<Listed[]>([])
  const [connector, setConnector] = useState<Connector | null>(null)
  const [values, setValues] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState("")
  const [error, setError] = useState("")
  const [pending, setPending] = useState<{ action: string; values: Record<string, string> } | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const workspace = workspaceId ? `&workspace=${encodeURIComponent(workspaceId)}` : ""
      const response = await fetch(`/api/studio/records?desk=${encodeURIComponent(desk)}${workspace}`)
      const body = (await response.json()) as { ok?: boolean; summary?: string; rows?: Listed[]; outbox?: Listed[]; connector?: Connector | null }
      if (response.status === 401) {
        setRows([])
        setOutbox([])
        setConnector(body.connector ?? null)
        setError("")
        setNotice("Sign in to load rows for this workspace. Nothing here is sample data.")
        return
      }
      setRows(body.rows ?? [])
      setOutbox(body.outbox ?? [])
      setConnector(body.connector ?? null)
      if (!response.ok && body.summary) setError(body.summary)
    } catch {
      setError("Could not load this desk.")
    } finally {
      setLoading(false)
    }
  }, [desk, workspaceId])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  if (!spec) return null

  async function send(action: string, next: Record<string, string>, confirmed = false) {
    setError("")
    setNotice("")
    const response = await fetch("/api/studio/records", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, desk, values: next, confirmed, workspaceId }),
    })
    const body = (await response.json()) as { summary?: string; pending?: boolean }
    if (body.pending) {
      setPending({ action, values: next })
      setNotice(body.summary || "Confirm to continue.")
      return
    }
    setPending(null)
    if (!response.ok) {
      setError(body.summary || "Could not save that.")
      return
    }
    setNotice(body.summary || "Saved.")
    if (action === "create") setValues({})
    await load()
  }

  function field(column: Column) {
    const value = values[column.name] ?? ""
    if (column.kind === "textarea") {
      return <textarea data-ava-field={column.name} value={value} onChange={(event) => setValues((current) => ({ ...current, [column.name]: event.target.value }))} className="min-h-24 rounded-2xl border border-ink/15 px-3 py-2" />
    }
    if (column.kind === "select") {
      return (
        <select data-ava-field={column.name} value={value || column.options?.[0] || ""} onChange={(event) => setValues((current) => ({ ...current, [column.name]: event.target.value }))} className="min-h-11 rounded-2xl border border-ink/15 px-3">
          {(column.options ?? []).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      )
    }
    return (
      <input
        data-ava-field={column.name}
        type={column.kind === "number" ? "number" : "text"}
        min={column.kind === "number" ? "0" : undefined}
        value={value}
        onChange={(event) => setValues((current) => ({ ...current, [column.name]: event.target.value }))}
        className="min-h-11 rounded-2xl border border-ink/15 px-3"
      />
    )
  }

  return (
    <section className={embedded ? "mt-10 border-t border-ink/10 pt-8" : ""}>
      {embedded ? null : <p className="text-xs font-semibold uppercase tracking-[0.18em] text-signal">Studio</p>}
      <h2 className={embedded ? "font-serif text-3xl" : "display mt-2 text-4xl md:text-5xl"}>{spec.title}</h2>
      <p className="mt-3 max-w-2xl text-ink-soft">{spec.lede}</p>
      {desk === "content" ? (
        <p className="mt-3 text-sm">
          <Link className="font-semibold text-signal underline" href="/studio/media">
            Open media files
          </Link>
        </p>
      ) : null}
      {desk === "youtube" ? (
        <p className="mt-3 text-sm text-ink-soft">
          Scripts can also be built in the <Link className="font-semibold text-signal underline" href="/studio/video">video maker</Link>. A channel connection lives on <Link className="font-semibold text-signal underline" href="/studio/social">Social</Link>. Neither uploads this row.
        </p>
      ) : null}
      {connector ? (
        <div className="mt-4 max-w-2xl rounded-3xl border border-ink/10 bg-mist px-4 py-3 text-sm">
          <p className="font-medium">{connector.connected ? `${connector.label} keys are set` : `${connector.label} is not connected`}</p>
          <p className="mt-1 text-ink-soft">{connector.note}</p>
          {connector.missing.length ? <p className="mt-2 text-ink-soft">Missing: {connector.missing.join(", ")}</p> : null}
        </div>
      ) : null}
      {notice ? <p className="mt-4 text-sm font-medium text-pine">{notice}</p> : null}
      {error ? <p className="mt-4 text-sm text-signal">{error}</p> : null}
      {pending ? (
        <div className="mt-4 flex gap-2">
          <button type="button" className="btn btn-signal" onClick={() => void send(pending.action, pending.values, true)}>
            Confirm
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setPending(null)}>
            Cancel
          </button>
        </div>
      ) : null}
      <form
        className="mt-6 grid max-w-xl gap-3 rounded-3xl border border-ink/10 bg-card p-4"
        onSubmit={(event) => {
          event.preventDefault()
          void send(values.id ? "update" : "create", values)
        }}
      >
        {spec.columns.map((column) => (
          <label key={column.name} className="grid gap-1 text-sm">
            <span className="font-medium">{column.label}</span>
            {field(column)}
          </label>
        ))}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-signal">
            {values.id ? "Update" : "Save"}
          </button>
          {values.id ? (
            <button type="button" className="btn btn-ghost" onClick={() => setValues({})}>
              Clear
            </button>
          ) : null}
        </div>
      </form>
      {loading ? <p className="mt-6 text-sm text-ink-soft">Loading this workspace…</p> : null}
      {!loading && rows.length === 0 ? <p className="mt-6 text-sm text-ink-soft">Nothing saved on this desk yet.</p> : null}
      <ul className="mt-4 grid gap-2">
        {rows.map((row) => (
          <li key={row.id} className="rounded-2xl border border-ink/10 bg-card px-4 py-3">
            <p className="font-medium">{row.title}</p>
            {row.meta ? <p className="text-sm text-ink-soft">{row.meta}</p> : null}
            <p className="mt-1 font-mono text-xs text-ink-soft">{row.id}</p>
            <div className="mt-2 flex flex-wrap gap-3">
              <button type="button" className="text-xs font-semibold text-signal" onClick={() => setValues({ ...(row.values ?? {}), id: row.id })}>
                Edit this
              </button>
              <button type="button" className="text-xs font-semibold text-ink-soft" onClick={() => void send("delete", { id: row.id })}>
                Delete
              </button>
              {spec.queue ? (
                <button type="button" className="text-xs font-semibold text-ink-soft" onClick={() => void send("queue", { id: row.id })}>
                  Queue
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      {spec.queue ? (
        <div className="mt-8">
          <h3 className="font-serif text-2xl">Outbox</h3>
          <p className="mt-2 max-w-2xl text-sm text-ink-soft">Approved rows stay held. This desk does not mark them delivered.</p>
          {outbox.length === 0 ? <p className="mt-3 text-sm text-ink-soft">The outbox is empty.</p> : null}
          <ul className="mt-3 grid gap-2">
            {outbox.map((row) => (
              <li key={row.id} className="rounded-2xl border border-ink/10 bg-card px-4 py-3 text-sm">
                <p className="font-medium">{row.status?.replace(/_/g, " ")}</p>
                <p className="text-ink-soft">{row.meta}</p>
                <div className="mt-2 flex gap-3">
                  <button type="button" className="text-xs font-semibold text-signal" onClick={() => void send("approve", { id: row.id, decision: "approve" })}>
                    Approve and hold
                  </button>
                  <button type="button" className="text-xs font-semibold text-ink-soft" onClick={() => void send("approve", { id: row.id, decision: "reject" })}>
                    Reject
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}
