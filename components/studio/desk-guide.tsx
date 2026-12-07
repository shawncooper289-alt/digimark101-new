"use client"

import { usePathname } from "next/navigation"
import { OpenAvaButton } from "@/components/ava/open-ava-button"
import { appByRoute } from "@/lib/studio/apps"

export function DeskGuide() {
  const pathname = usePathname()
  const app = appByRoute(pathname)
  if (!app) return null
  return (
    <aside className="mb-6 flex flex-wrap items-start justify-between gap-3 rounded-3xl border border-ink/10 bg-card px-4 py-3">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-signal">Ava on this desk</p>
        <p className="mt-1 text-sm text-ink-soft">{app.guidance}</p>
      </div>
      <OpenAvaButton className="btn btn-signal">Ask Ava</OpenAvaButton>
    </aside>
  )
}
