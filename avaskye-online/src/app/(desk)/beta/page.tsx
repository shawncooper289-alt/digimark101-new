import Link from "next/link"
import { loadBetaDesk } from "@/lib/beta-office"
import { NOTES_PER_USER, SESSIONS_PER_USER, cell, clip, type BetaClientCard, type BetaNote, type OfficeRow } from "@/lib/beta-clients"
import { readOfficeOwner } from "@/lib/office-store"

export const dynamic = "force-dynamic"

function noteList(notes: BetaNote[]) {
  if (notes.length === 0) return <p className="mt-3 text-sm text-muted">No beta note from this account yet.</p>
  return (
    <ul className="mt-3 grid gap-2">
      {notes.map((note) => (
        <li key={note.id || note.createdAt} className="rounded-2xl border border-border px-3 py-2 text-sm">
          <p>{note.body}</p>
          <p className="mt-1 text-muted">{note.page || "studio"} · {note.createdAt}</p>
        </li>
      ))}
    </ul>
  )
}

function ClientCard({ client, summaryHidden }: { client: BetaClientCard; summaryHidden: boolean }) {
  const setup = client.onboarding
  const outcomes = client.outcomes
  return (
    <li className="rounded-3xl border border-border bg-surface p-5">
      <p className="font-medium">{client.email}</p>
      <p className="mt-1 text-sm text-muted">
        Seat {client.status} · source {client.source} · beta {client.isBeta ? "yes" : "no"} · plan {client.plan || "unset"}
      </p>
      <p className="text-sm text-muted">Invite {client.inviteSentAt || "not sent"}{client.userId ? ` · user ${client.userId}` : ""}</p>
      <h2 className="mt-4 text-lg">Setup</h2>
      {setup ? (
        <div className="mt-2 grid gap-1 text-sm">
          <p>{setup.complete ? "Onboarding confirmed." : "Onboarding not confirmed yet."} {setup.filled} of {setup.total} summary fields filled.</p>
          {setup.clientName ? <p>Name: {setup.clientName}</p> : null}
          {setup.businessName ? <p>Business: {setup.businessName}</p> : null}
          {setup.niche ? <p>Niche: {setup.niche}</p> : null}
          {setup.offer ? <p>Offer: {setup.offer}</p> : null}
          {setup.goals ? <p>Goal: {setup.goals}</p> : null}
          {setup.roadblock ? <p>Roadblock: {setup.roadblock}</p> : null}
          {setup.website ? <p>Website: {setup.website}</p> : null}
          {setup.plan ? <p>Growth plan: {setup.plan}</p> : null}
        </div>
      ) : (
        <p className="mt-2 text-sm text-muted">{summaryHidden ? "Setup summary is waiting on the office service key." : "No onboarding row for this account yet."}</p>
      )}
      <p className="mt-3 text-sm text-muted">
        Interview outcomes: {outcomes.completed} completed · {outcomes.skipped} skipped · {outcomes.corrected} corrected
        {outcomes.niches.length ? ` · ${outcomes.niches.join(", ")}` : ""}
        {outcomes.shown >= SESSIONS_PER_USER ? ` · latest ${SESSIONS_PER_USER}` : ""}
      </p>
      <h2 className="mt-4 text-lg">Notes</h2>
      {noteList(client.notes)}
      {client.notes.length >= NOTES_PER_USER ? <p className="mt-2 text-sm text-muted">Showing the latest {NOTES_PER_USER} notes from this account.</p> : null}
    </li>
  )
}

function adjustmentLine(row: OfficeRow) {
  const id = cell(row, "id") || cell(row, "created_at") || "row"
  const text = cell(row, "body") || cell(row, "note") || cell(row, "suggestion") || cell(row, "summary") || clip(JSON.stringify(row), 240)
  const when = cell(row, "created_at")
  return { id, text, when }
}

export default async function BetaClientsPage() {
  const owner = await readOfficeOwner()
  if (!owner) return null
  const desk = await loadBetaDesk()
  return (
    <section>
      <h1 className="text-5xl" style={{ fontFamily: "var(--font-display-loaded), serif" }}>Beta clients</h1>
      <p className="mt-3 max-w-2xl text-muted">
        Beta seats on the shared project: status, the beta flag, how far account setup got, and the notes that account sent.
        Phone, tax id, and street address stay on the client&apos;s own row. The note log is also on <Link className="underline" href="/feedback">Beta notes</Link>.
      </p>
      {desk.seatsUnavailable ? (
        <p className="mt-6 text-muted">Beta seats could not be read. Apply 20261028_beta_onboarding.sql on the shared project, and keep the office service key on this server.</p>
      ) : null}
      {desk.onboardingUnavailable ? (
        <p className="mt-4 text-muted">The setup summary needs the office service key. Seat status and beta notes still use the owner read policies.</p>
      ) : null}
      {desk.notesUnavailable ? <p className="mt-4 text-muted">Beta notes could not be read. The owner select policy is on beta_feedback after 20261028_beta_onboarding.sql.</p> : null}
      {desk.sessionsUnavailable ? <p className="mt-4 text-muted">Interview outcomes could not be read. Those rows stay owner-only and do not store the answer.</p> : null}
      {desk.clients.length === 0 && !desk.seatsUnavailable ? (
        <p className="mt-8 text-muted">No beta seats yet. A tester who finishes the form on digimark101.com/beta shows up here.</p>
      ) : (
        <ul className="mt-8 grid gap-4">
          {desk.clients.map((client) => <ClientCard key={client.id || client.email} client={client} summaryHidden={desk.onboardingUnavailable} />)}
        </ul>
      )}
      {desk.notesWithoutSeat.length > 0 ? (
        <div className="mt-10">
          <h2 className="text-3xl" style={{ fontFamily: "var(--font-display-loaded), serif" }}>Notes without a beta seat</h2>
          {noteList(desk.notesWithoutSeat)}
        </div>
      ) : null}
      {desk.adjustments.length > 0 ? (
        <div className="mt-10">
          <h2 className="text-3xl" style={{ fontFamily: "var(--font-display-loaded), serif" }}>Later adjustments</h2>
          {desk.adjustments.map((group) => (
            <div key={group.table} className="mt-4">
              <p className="text-sm text-muted">{group.table}</p>
              <ul className="mt-2 grid gap-2">
                {group.rows.map((row) => {
                  const line = adjustmentLine(row)
                  return (
                    <li key={line.id} className="rounded-2xl border border-border bg-surface px-4 py-3 text-sm">
                      <p>{line.text}</p>
                      {line.when ? <p className="mt-1 text-muted">{line.when}</p> : null}
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  )
}
