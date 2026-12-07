import { deskClients } from "@/lib/desk"
import { officeConfig, officeProjectHost, ownerEmails, readOfficeOwner } from "@/lib/office-store"

export default async function AccountsPage() {
  const current = await readOfficeOwner()
  const all = await deskClients()
  const emails = ownerEmails()
  const founders = all.filter((user) => user.role === "owner" || emails.includes(user.email.toLowerCase()))
  const config = officeConfig()

  return (
    <section>
      <h1 className="text-5xl" style={{ fontFamily: "var(--font-display-loaded), serif" }}>Accounts</h1>
      <p className="mt-3 max-w-2xl text-muted">
        Free founder accounts. These are owner accounts. They are managed from this office. digimark101.com shows a normal client login with no owner label, no Founder office link, and no workspace switcher.
      </p>

      <div className="mt-8 rounded-3xl border border-border bg-surface p-5">
        <p className="text-xs uppercase tracking-[0.18em] text-accent">Open free founder accounts</p>
        <p className="mt-2 text-sm text-muted">
          Sign in on digimark101.com with the same email and password as this office. Both sites use one Supabase Auth directory when they share {config.url ? officeProjectHost() : "the same NEXT_PUBLIC_SUPABASE_URL"}. A session cookie on avaskye.online is not sent to digimark101.com, so each site asks for that password in its own browser.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <a
            href="https://www.digimark101.com/login"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full bg-accent px-5 py-2 text-sm font-medium text-black"
          >
            Open DigiMark101 Login
          </a>
          <a
            href="https://www.digimark101.com/studio"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-border px-5 py-2 text-sm"
          >
            Open Studio
          </a>
        </div>
        <p className="mt-4 text-xs text-muted">
          Ask Ava to set up a free account. She&apos;ll just ask what she needs.
        </p>
      </div>

      {current ? (
        <div className="mt-8 rounded-3xl border border-border bg-surface p-5">
          <p className="text-xs uppercase tracking-[0.18em] text-accent">Current session</p>
          <p className="mt-2 font-medium">{current.email}</p>
          <p className="text-sm text-muted">ID: {current.id}</p>
        </div>
      ) : null}

      <div className="mt-8">
        <h2 className="text-2xl">Founder / owner accounts</h2>
        <p className="mt-2 text-sm text-muted">
          OWNER_EMAIL on this server: {config.owner || "not set"}{emails.length > 1 ? ` (+ ${emails.length - 1} more)` : ""}
        </p>
        {founders.length === 0 ? (
          <p className="mt-6 text-muted">No owner or founder accounts could be listed. The service role is required to read the auth admin endpoint.</p>
        ) : (
          <ul className="mt-6 grid gap-3">
            {founders.map((user) => (
              <li key={user.id} className="rounded-3xl border border-border bg-surface p-4">
                <p className="font-medium">{user.email}</p>
                <p className="text-sm text-muted">
                  Role: {user.role} · Created: {user.created ? new Date(user.created).toLocaleDateString() : "unknown"} · {user.id}
                </p>
                {emails.includes(user.email.toLowerCase()) ? <p className="mt-1 text-xs text-accent">Matches OWNER_EMAIL — free, accessed from this office only</p> : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-10 max-w-2xl text-sm text-muted">
        <p>Office work that lives on this site: grant a seat and read billing, beta clients and their notes, leads, CRM, campaigns, mail, media, records, reports, helpers, and the managed-backend list under Tools.</p>
        <p className="mt-3">Still opened on digimark101.com, so this office stays the owner desk: the client Studio itself, starting a managed backend at /studio/backend, PayPal checkout, and the public beta join form. The lead cron runs on that site. Its results are read here under Leads.</p>
        <p className="mt-3">Full client list lives on the Clients page. digimark101.com shows a normal client login. Add more emails to OWNER_EMAIL in Vercel for additional free founder accounts.</p>
      </div>
    </section>
  )
}
