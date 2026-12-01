"use client"

import { useEffect, useState } from "react"
import { usePlatform } from "@/components/studio/platform-provider"

type Listed = { id: string; title: string; meta: string }

export function DeskCounts() {
  const platform = usePlatform()
  const workspaceId = platform.workspaceId ?? ""
  const [rows, setRows] = useState<Listed[]>([])
  const [note, setNote] = useState("")

  useEffect(() => {
    let cancelled = false
    const workspace = workspaceId ? `&workspace=${encodeURIComponent(workspaceId)}` : ""
    fetch(`/api/studio/records?desk=counts${workspace}`)
      .then((response) => response.json())
      .then((body: { summary?: string; rows?: Listed[] }) => {
        if (cancelled) return
        setRows(body.rows ?? [])
        setNote(body.summary || "")
      })
      .catch(() => {
        if (!cancelled) setNote("Could not load these counts.")
      })
    return () => {
      cancelled = true
    }
  }, [workspaceId])

  if (!rows.length && !note) return null
  return (
    <section className="mt-10">
      <h2 className="font-serif text-3xl">Desk counts</h2>
      <p className="mt-2 max-w-2xl text-sm text-ink-soft">{note}</p>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {rows.map((row) => (
          <li key={row.id} className="rounded-2xl border border-ink/10 bg-card px-4 py-3">
            <p className="text-sm text-ink-soft">{row.title}</p>
            <p className="font-medium">{row.meta}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
