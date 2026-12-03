"use client"

import Link from "next/link"
import { usePlatform } from "@/components/studio/platform-provider"
import { visibleApps } from "@/lib/studio/apps"

export function AppGrid() {
  const platform = usePlatform()
  const founder = platform.isOwner
  const seat = founder ? "owner" : platform.seat
  const apps = visibleApps(seat, founder).filter((app) => app.grid)
  return (
    <div className="mt-8">
      <h2 className="font-serif text-2xl">Work</h2>
      <p className="mt-2 max-w-2xl text-sm text-ink-soft">Every desk below saves in this workspace. A desk that names a carrier, ad network, or payment call does not make that call.</p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {apps.map((app) => (
          <li key={app.id}>
            <Link href={app.route} className="block h-full rounded-3xl border border-ink/10 bg-card p-4 hover:border-ink/30">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-medium">{app.name}</h3>
                <span className="rounded-full border border-ink/15 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-signal">
                  {app.connector ? "Outbox" : "Saved here"}
                </span>
              </div>
              <p className="mt-2 text-sm text-ink-soft">{app.description}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
