import Link from "next/link"
import { deskRowsMaybe, text } from "@/lib/desk"
import { emailsForUsers } from "@/lib/beta-office"

export default async function FeedbackPage() {
  const notes = (await deskRowsMaybe("beta_feedback", "select=id,user_id,body,page,created_at&order=created_at.desc&limit=100")) ?? []
  const sessions = (await deskRowsMaybe("onboarding_sessions", "select=id,question_id,outcome,niche,created_at&order=created_at.desc&limit=100")) ?? []
  const emails = await emailsForUsers(notes.map((row) => text(row, "user_id")))
  return (
    <section>
      <h1 className="text-5xl" style={{ fontFamily: "var(--font-display-loaded), serif" }}>Beta notes</h1>
      <p className="mt-3 max-w-2xl text-muted">
        Notes from beta seats, plus anonymized onboarding outcomes. Answers, names, and emails are not in the outcome log.
        Each beta account is on <Link className="underline" href="/beta">Beta clients</Link>.
      </p>
      <h2 className="mt-10 text-3xl" style={{ fontFamily: "var(--font-display-loaded), serif" }}>What&apos;s missing / what broke</h2>
      {notes.length === 0 ? <p className="mt-4 text-muted">No beta notes yet. Apply 20261028_beta_onboarding.sql, then a beta account can send one from the studio.</p> : (
        <ul className="mt-4 grid gap-3">
          {notes.map((row) => {
            const userId = text(row, "user_id")
            const who = emails.get(userId) || userId
            return (
              <li key={text(row, "id")} className="rounded-3xl border border-border bg-surface p-4">
                <p>{text(row, "body")}</p>
                <p className="mt-2 text-sm text-muted">{text(row, "page") || "studio"} · {text(row, "created_at")} · {who}</p>
              </li>
            )
          })}
        </ul>
      )}
      <h2 className="mt-10 text-3xl" style={{ fontFamily: "var(--font-display-loaded), serif" }}>Onboarding outcomes</h2>
      {sessions.length === 0 ? <p className="mt-4 text-muted">No interview outcomes yet.</p> : (
        <ul className="mt-4 grid gap-2">
          {sessions.map((row) => (
            <li key={text(row, "id")} className="rounded-2xl border border-border bg-surface px-4 py-3 text-sm">
              {text(row, "question_id")} · {text(row, "outcome")} · {text(row, "niche") || "no niche yet"} · {text(row, "created_at")}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
